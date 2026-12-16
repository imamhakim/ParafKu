"""Layanan pemrosesan PDF (PyMuPDF), pembuatan QR Code, dan pemetaan koordinat relatif."""

import io
from dataclasses import dataclass
from pathlib import Path

import pymupdf as fitz  # PyMuPDF
import qrcode
from PIL import Image, UnidentifiedImageError

from app.config import settings
from app.schemas.document import ElementBoxPlacement, SigningPlacementPayload


class PdfProcessingError(ValueError):
    """Error validasi atau pemrosesan file PDF dan gambar tanda tangan."""


@dataclass(frozen=True)
class SealedPdfResult:
    """Hasil penyegelan PDF sebelum hashing & signing kriptografis."""

    final_pdf_bytes: bytes
    page_count: int
    file_size_bytes: int


def sanitize_filename(raw_filename: str | None, fallback: str = "dokumen.pdf") -> str:
    """Membersihkan nama file dari karakter path berbahaya."""
    if not raw_filename:
        return fallback
    clean_name = Path(raw_filename).name.strip()
    if not clean_name:
        return fallback
    if not clean_name.lower().endswith(".pdf"):
        clean_name = f"{clean_name}.pdf"
    return clean_name[:250]


def validate_and_normalize_signature_image(image_bytes: bytes) -> bytes:
    """Memvalidasi gambar tanda tangan dan menormalisasinya menjadi PNG RGBA transparan."""
    if not image_bytes:
        raise PdfProcessingError("Gambar tanda tangan tidak boleh kosong.")
    if len(image_bytes) > 5 * 1024 * 1024:
        raise PdfProcessingError("Ukuran gambar tanda tangan maksimal 5 MB.")

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(image_bytes)) as img:
            if img.width <= 0 or img.height <= 0 or img.width > 4096 or img.height > 4096:
                raise PdfProcessingError("Dimensi gambar tanda tangan tidak valid.")
            rgba_img = img.convert("RGBA")
            output = io.BytesIO()
            rgba_img.save(output, format="PNG")
            return output.getvalue()
    except (UnidentifiedImageError, OSError) as exc:
        raise PdfProcessingError("File tanda tangan harus berupa gambar PNG/JPEG yang valid.") from exc


def generate_qr_png_bytes(verify_url: str) -> bytes:
    """Membuat gambar QR Code PNG beresolusi tinggi untuk tautan verifikasi publik."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(verify_url)
    qr.make(fit=True)

    qr_img = qr.make_image(fill_color="#0F172A", back_color="#FFFFFF").convert("RGBA")
    buffer = io.BytesIO()
    qr_img.save(buffer, format="PNG")
    return buffer.getvalue()


def _percent_box_to_fitz_rect(page: fitz.Page, box: ElementBoxPlacement) -> fitz.Rect:
    """Mengonversi koordinat persentase relatif menjadi fitz.Rect pada halaman PDF."""
    page_rect = page.rect
    x0 = page_rect.x0 + (box.x_percent / 100.0) * page_rect.width
    y0 = page_rect.y0 + (box.y_percent / 100.0) * page_rect.height
    x1 = x0 + (box.width_percent / 100.0) * page_rect.width
    y1 = y0 + (box.height_percent / 100.0) * page_rect.height

    # Pastikan tetap berada dalam batas area halaman yang terlihat.
    x0 = max(page_rect.x0, min(x0, page_rect.x1 - 1.0))
    y0 = max(page_rect.y0, min(y0, page_rect.y1 - 1.0))
    x1 = max(x0 + 1.0, min(x1, page_rect.x1))
    y1 = max(y0 + 1.0, min(y1, page_rect.y1))
    return fitz.Rect(x0, y0, x1, y1)


def validate_pdf_bytes(pdf_bytes: bytes) -> int:
    """Memvalidasi integritas dasar PDF dan mengembalikan jumlah halaman."""
    max_bytes = settings.MAX_PDF_SIZE_MB * 1024 * 1024
    if not pdf_bytes:
        raise PdfProcessingError("File PDF tidak boleh kosong.")
    if len(pdf_bytes) > max_bytes:
        raise PdfProcessingError(f"Ukuran file PDF melebihi batas maksimal {settings.MAX_PDF_SIZE_MB} MB.")

    try:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
            if doc.needs_pass or doc.is_encrypted:
                raise PdfProcessingError("File PDF dilindungi kata sandi dan tidak dapat diproses.")
            if doc.page_count < 1:
                raise PdfProcessingError("File PDF tidak memiliki halaman.")
            return doc.page_count
    except PdfProcessingError:
        raise
    except Exception as exc:
        raise PdfProcessingError("File yang diunggah bukan dokumen PDF yang valid atau file rusak.") from exc


def embed_signature_and_qr(
    pdf_bytes: bytes,
    signature_image_bytes: bytes,
    placement: SigningPlacementPayload,
    verify_url: str,
) -> SealedPdfResult:
    """
    Menempelkan gambar tanda tangan visual dan QR Code ke halaman PDF terpilih.

    Mengembalikan byte PDF final yang siap di-hash dengan SHA-256 dan ditandatangani.
    """
    validate_pdf_bytes(pdf_bytes)
    normalized_sig_bytes = validate_and_normalize_signature_image(signature_image_bytes)
    qr_png_bytes = generate_qr_png_bytes(verify_url)

    try:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
            page_count = doc.page_count

            if placement.signature.page_number > page_count:
                raise PdfProcessingError(
                    f"Nomor halaman tanda tangan ({placement.signature.page_number}) "
                    f"melebihi jumlah halaman PDF ({page_count})."
                )
            if placement.qr_code.page_number > page_count:
                raise PdfProcessingError(
                    f"Nomor halaman QR Code ({placement.qr_code.page_number}) "
                    f"melebihi jumlah halaman PDF ({page_count})."
                )

            sig_page = doc[placement.signature.page_number - 1]
            sig_rect = _percent_box_to_fitz_rect(sig_page, placement.signature)
            sig_page.insert_image(
                sig_rect,
                stream=normalized_sig_bytes,
                keep_proportion=True,
                overlay=True,
            )

            qr_page = doc[placement.qr_code.page_number - 1]
            qr_rect = _percent_box_to_fitz_rect(qr_page, placement.qr_code)
            qr_page.insert_image(
                qr_rect,
                stream=qr_png_bytes,
                keep_proportion=True,
                overlay=True,
            )

            final_pdf_bytes = doc.tobytes(garbage=3, deflate=True)
            return SealedPdfResult(
                final_pdf_bytes=final_pdf_bytes,
                page_count=page_count,
                file_size_bytes=len(final_pdf_bytes),
            )
    except PdfProcessingError:
        raise
    except Exception as exc:
        raise PdfProcessingError("Terjadi kesalahan saat menyematkan tanda tangan ke PDF.") from exc
