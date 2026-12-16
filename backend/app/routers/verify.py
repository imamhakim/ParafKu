"""Router verifikasi publik (tanpa autentikasi) melalui ID/QR maupun upload file PDF."""

import hmac
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import get_db
from app.models.document import DocumentStatus, SignedDocument
from app.schemas.document import (
    CryptoDetailsResponse,
    PublicDocumentMetadataResponse,
    VerifyUploadResponse,
)
from app.services.crypto_service import compute_sha256, verify_sha256_digest

router = APIRouter(prefix="/api/verify", tags=["Verifikasi Publik"])


def _build_crypto_details(doc: SignedDocument) -> CryptoDetailsResponse:
    """Membangun detail kriptografi untuk ditampilkan di accordion halaman verifikasi."""
    return CryptoDetailsResponse(
        key_algorithm=doc.signer.key_algorithm,
        sha256_hash=doc.sha256_hash,
        digital_signature=doc.digital_signature,
        public_key_pem=doc.signer.public_key_pem,
    )


@router.get(
    "/{doc_id}",
    response_model=PublicDocumentMetadataResponse,
    summary="Ambil metadata dokumen publik berdasarkan ID atau hasil scan QR",
)
def verify_by_doc_id(doc_id: str, db: Session = Depends(get_db)) -> PublicDocumentMetadataResponse:
    """Menampilkan metadata penandatanganan asli dan status aktif/dicabut tanpa perlu login."""
    doc = (
        db.query(SignedDocument)
        .options(joinedload(SignedDocument.signer))
        .filter(SignedDocument.doc_id == doc_id.strip())
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dokumen tidak ditemukan. Pastikan ID atau tautan verifikasi sudah benar.",
        )

    is_revoked = doc.status == DocumentStatus.REVOKED.value
    if is_revoked:
        traffic_light = "YELLOW"
        headline = "Tanda Tangan Telah Dicabut"
        message = (
            "Dokumen ini tercatat pernah ditandatangani secara sah, "
            "namun statusnya telah dinonaktifkan (dicabut) oleh penanda tangan."
        )
    else:
        traffic_light = "GREEN"
        headline = "Dokumen Terdaftar & Sah"
        message = (
            "Catatan tanda tangan asli ditemukan. Unggah file PDF Anda di area pemeriksaan "
            "untuk memastikan isi dokumen utuh dan tidak pernah diubah."
        )

    return PublicDocumentMetadataResponse(
        doc_id=doc.doc_id,
        original_filename=doc.original_filename,
        signer_name=doc.signer.full_name,
        file_size_bytes=doc.file_size_bytes,
        page_count=doc.page_count,
        status=doc.status,
        traffic_light=traffic_light,
        headline=headline,
        message=message,
        signed_at=doc.signed_at,
        revoked_at=doc.revoked_at,
        revoke_reason=doc.revoke_reason,
        crypto_details=_build_crypto_details(doc),
    )


@router.post(
    "/upload",
    response_model=VerifyUploadResponse,
    summary="Verifikasi keaslian dan integritas byte file PDF yang diunggah",
)
async def verify_uploaded_pdf(
    pdf_file: UploadFile = File(..., description="File PDF yang ingin diperiksa keasliannya"),
    expected_doc_id: Optional[str] = Form(
        default=None,
        description="ID dokumen opsional jika verifikasi dilakukan dari halaman detail QR",
    ),
    db: Session = Depends(get_db),
) -> VerifyUploadResponse:
    """
    Menghitung ulang SHA-256 dari byte file PDF yang diunggah dan memverifikasi
    tanda tangan Ed25519 menggunakan public key penanda tangan.
    Perubahan 1 bit sekalipun langsung terdeteksi sebagai tidak valid (RED).
    """
    pdf_bytes = await pdf_file.read()
    max_bytes = settings.MAX_PDF_SIZE_MB * 1024 * 1024

    if not pdf_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File yang diunggah kosong.",
        )
    if len(pdf_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ukuran file melebihi batas maksimal {settings.MAX_PDF_SIZE_MB} MB.",
        )

    uploaded_sha256, uploaded_digest = compute_sha256(pdf_bytes)
    clean_expected_id = expected_doc_id.strip() if expected_doc_id and expected_doc_id.strip() else None

    if clean_expected_id is not None:
        doc = (
            db.query(SignedDocument)
            .options(joinedload(SignedDocument.signer))
            .filter(SignedDocument.doc_id == clean_expected_id)
            .first()
        )
        if doc is None:
            return VerifyUploadResponse(
                traffic_light="RED",
                is_valid=False,
                status="INVALID",
                headline="Dokumen Tidak Terdaftar",
                message="ID dokumen pembanding tidak ditemukan dalam sistem kami.",
                uploaded_sha256=uploaded_sha256,
            )

        if not hmac.compare_digest(uploaded_sha256, doc.sha256_hash):
            return VerifyUploadResponse(
                traffic_light="RED",
                is_valid=False,
                status="INVALID",
                headline="Dokumen Tidak Cocok atau Telah Diubah",
                message=(
                    "File PDF yang Anda unggah tidak cocok dengan dokumen asli yang tercatat. "
                    "Isi dokumen kemungkinan telah dimodifikasi setelah ditandatangani."
                ),
                doc_id=doc.doc_id,
                original_filename=doc.original_filename,
                signer_name=doc.signer.full_name,
                signed_at=doc.signed_at,
                uploaded_sha256=uploaded_sha256,
                crypto_details=_build_crypto_details(doc),
            )
    else:
        doc = (
            db.query(SignedDocument)
            .options(joinedload(SignedDocument.signer))
            .filter(SignedDocument.sha256_hash == uploaded_sha256)
            .order_by(SignedDocument.signed_at.desc())
            .first()
        )
        if doc is None:
            return VerifyUploadResponse(
                traffic_light="RED",
                is_valid=False,
                status="INVALID",
                headline="Dokumen Tidak Valid atau Tidak Terdaftar",
                message=(
                    "File PDF ini tidak cocok dengan catatan dokumen asli mana pun. "
                    "Dokumen mungkin belum pernah ditandatangani atau telah mengalami perubahan."
                ),
                uploaded_sha256=uploaded_sha256,
            )

    signature_valid = verify_sha256_digest(
        digest_bytes=uploaded_digest,
        signature_b64=doc.digital_signature,
        public_key_pem=doc.signer.public_key_pem,
    )
    if not signature_valid:
        return VerifyUploadResponse(
            traffic_light="RED",
            is_valid=False,
            status="INVALID",
            headline="Tanda Tangan Kriptografi Tidak Valid",
            message="Verifikasi tanda tangan digital menggunakan kunci publik gagal.",
            doc_id=doc.doc_id,
            original_filename=doc.original_filename,
            signer_name=doc.signer.full_name,
            signed_at=doc.signed_at,
            uploaded_sha256=uploaded_sha256,
            crypto_details=_build_crypto_details(doc),
        )

    if doc.status == DocumentStatus.REVOKED.value:
        return VerifyUploadResponse(
            traffic_light="YELLOW",
            is_valid=False,
            status="REVOKED",
            headline="Dokumen Asli, Namun Tanda Tangan Dicabut",
            message=(
                "Integritas file PDF utuh dan cocok dengan catatan asli, "
                "tetapi tanda tangan telah dicabut oleh penanda tangan."
            ),
            doc_id=doc.doc_id,
            original_filename=doc.original_filename,
            signer_name=doc.signer.full_name,
            signed_at=doc.signed_at,
            revoked_at=doc.revoked_at,
            revoke_reason=doc.revoke_reason,
            uploaded_sha256=uploaded_sha256,
            crypto_details=_build_crypto_details(doc),
        )

    return VerifyUploadResponse(
        traffic_light="GREEN",
        is_valid=True,
        status="VALID",
        headline="Dokumen Asli & Valid",
        message="Keaslian dokumen terverifikasi. Isi dokumen utuh dan tidak pernah diubah.",
        doc_id=doc.doc_id,
        original_filename=doc.original_filename,
        signer_name=doc.signer.full_name,
        signed_at=doc.signed_at,
        uploaded_sha256=uploaded_sha256,
        crypto_details=_build_crypto_details(doc),
    )
