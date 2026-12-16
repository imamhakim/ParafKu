"""Router pengelolaan dokumen: pembubuhan tanda tangan, riwayat, unduh, dan pencabutan."""

import secrets
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import get_current_user
from app.database import get_db
from app.models.document import DocumentStatus, SignedDocument
from app.models.user import User
from app.schemas.document import (
    RevokeDocumentRequest,
    SignedDocumentResponse,
    SigningPlacementPayload,
)
from app.services.crypto_service import compute_sha256, sign_sha256_digest
from app.services.pdf_service import (
    PdfProcessingError,
    embed_signature_and_qr,
    sanitize_filename,
)

router = APIRouter(prefix="/api/documents", tags=["Dokumen & Tanda Tangan"])


def _to_document_response(doc: SignedDocument) -> SignedDocumentResponse:
    """Memetakan model SignedDocument menjadi skema response lengkap."""
    base_frontend = settings.FRONTEND_URL.rstrip("/")
    return SignedDocumentResponse(
        doc_id=doc.doc_id,
        original_filename=doc.original_filename,
        file_size_bytes=doc.file_size_bytes,
        page_count=doc.page_count,
        sha256_hash=doc.sha256_hash,
        status=doc.status,
        signed_at=doc.signed_at,
        revoked_at=doc.revoked_at,
        revoke_reason=doc.revoke_reason,
        verify_url=f"{base_frontend}/verify/{doc.doc_id}",
        download_url=f"/api/documents/{doc.doc_id}/download",
    )


@router.post(
    "/sign",
    response_model=SignedDocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Bubuhkan tanda tangan visual + QR Code dan segel PDF secara kriptografis",
)
async def sign_document(
    pdf_file: UploadFile = File(..., description="File PDF asli yang akan ditandatangani"),
    signature_image: UploadFile = File(..., description="Gambar tanda tangan PNG transparan"),
    placement_json: str = Form(
        ...,
        alias="placement",
        description="JSON koordinat persentase relatif untuk tanda tangan dan QR Code",
    ),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SignedDocumentResponse:
    """Menempelkan tanda tangan + QR ke PDF, menghitung SHA-256, menandatangani, dan menyimpan."""
    try:
        placement = SigningPlacementPayload.model_validate_json(placement_json)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Format koordinat penempatan tanda tangan tidak valid.",
        ) from exc

    pdf_bytes = await pdf_file.read()
    sig_bytes = await signature_image.read()

    doc_id = secrets.token_hex(12)
    verify_url = f"{settings.FRONTEND_URL.rstrip('/')}/verify/{doc_id}"

    try:
        sealed = embed_signature_and_qr(
            pdf_bytes=pdf_bytes,
            signature_image_bytes=sig_bytes,
            placement=placement,
            verify_url=verify_url,
        )
    except PdfProcessingError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    sha256_hex, sha256_digest = compute_sha256(sealed.final_pdf_bytes)
    digital_signature = sign_sha256_digest(sha256_digest, current_user.encrypted_private_key)

    stored_filename = f"{doc_id}.pdf"
    settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    destination_path = (settings.STORAGE_DIR / stored_filename).resolve()
    destination_path.write_bytes(sealed.final_pdf_bytes)

    clean_original_name = sanitize_filename(pdf_file.filename)
    doc_record = SignedDocument(
        doc_id=doc_id,
        user_id=current_user.id,
        original_filename=clean_original_name,
        stored_filename=stored_filename,
        file_size_bytes=sealed.file_size_bytes,
        page_count=sealed.page_count,
        sha256_hash=sha256_hex,
        digital_signature=digital_signature,
        placement_metadata=placement.model_dump_json(),
        status=DocumentStatus.VALID.value,
    )

    try:
        db.add(doc_record)
        db.commit()
        db.refresh(doc_record)
    except Exception:
        destination_path.unlink(missing_ok=True)
        db.rollback()
        raise

    return _to_document_response(doc_record)


@router.get(
    "",
    response_model=list[SignedDocumentResponse],
    summary="Daftar riwayat dokumen yang telah ditandatangani pengguna",
)
def list_my_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SignedDocumentResponse]:
    """Mengambil seluruh dokumen yang pernah ditandatangani oleh pengguna aktif."""
    docs = (
        db.query(SignedDocument)
        .filter(SignedDocument.user_id == current_user.id)
        .order_by(SignedDocument.signed_at.desc())
        .all()
    )
    return [_to_document_response(doc) for doc in docs]


@router.get(
    "/{doc_id}/download",
    summary="Unduh ulang file PDF yang telah bertanda tangan",
)
def download_signed_document(
    doc_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Mengirimkan file PDF bertanda tangan milik pengguna sebagai unduhan."""
    doc = (
        db.query(SignedDocument)
        .filter(
            SignedDocument.doc_id == doc_id,
            SignedDocument.user_id == current_user.id,
        )
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dokumen tidak ditemukan.",
        )

    storage_root = settings.STORAGE_DIR.resolve()
    file_path = (storage_root / doc.stored_filename).resolve()
    if not str(file_path).startswith(str(storage_root)) or not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File PDF tersimpan tidak ditemukan di server.",
        )

    download_name = f"bertanda-tangan-{doc.original_filename}"
    return FileResponse(
        path=file_path,
        media_type="application/pdf",
        filename=download_name,
    )


@router.post(
    "/{doc_id}/revoke",
    response_model=SignedDocumentResponse,
    summary="Cabut (nonaktifkan) tanda tangan pada dokumen",
)
def revoke_document(
    doc_id: str,
    payload: Optional[RevokeDocumentRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SignedDocumentResponse:
    """Menandai dokumen sebagai REVOKED sehingga verifikasi publik menampilkan status kuning."""
    doc = (
        db.query(SignedDocument)
        .filter(
            SignedDocument.doc_id == doc_id,
            SignedDocument.user_id == current_user.id,
        )
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dokumen tidak ditemukan.",
        )

    if doc.status == DocumentStatus.REVOKED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tanda tangan pada dokumen ini sudah dicabut sebelumnya.",
        )

    doc.status = DocumentStatus.REVOKED.value
    doc.revoked_at = datetime.now(timezone.utc)
    doc.revoke_reason = payload.reason.strip() if payload and payload.reason else None

    db.commit()
    db.refresh(doc)
    return _to_document_response(doc)
