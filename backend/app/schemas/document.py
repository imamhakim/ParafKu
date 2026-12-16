"""Skema Pydantic untuk penandatanganan, riwayat, pencabutan, dan verifikasi dokumen."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ElementBoxPlacement(BaseModel):
    """Koordinat dan ukuran elemen dalam persentase relatif terhadap halaman PDF."""

    page_number: int = Field(..., ge=1, description="Nomor halaman PDF (dimulai dari 1)")
    x_percent: float = Field(..., ge=0.0, le=100.0)
    y_percent: float = Field(..., ge=0.0, le=100.0)
    width_percent: float = Field(..., gt=0.0, le=100.0)
    height_percent: float = Field(..., gt=0.0, le=100.0)

    @model_validator(mode="after")
    def validate_bounds(self) -> "ElementBoxPlacement":
        """Memastikan kotak elemen tidak keluar dari batas wajar halaman."""
        if self.x_percent + self.width_percent > 100.5:
            raise ValueError("Posisi horizontal dan lebar elemen melebihi batas halaman (100%).")
        if self.y_percent + self.height_percent > 100.5:
            raise ValueError("Posisi vertikal dan tinggi elemen melebihi batas halaman (100%).")
        return self


class SigningPlacementPayload(BaseModel):
    """Koordinat penempatan tanda tangan visual dan QR Code."""

    signature: ElementBoxPlacement
    qr_code: ElementBoxPlacement
    signature_mode: Optional[Literal["draw", "type", "upload"]] = "draw"


class SignedDocumentResponse(BaseModel):
    """Ringkasan dokumen yang telah ditandatangani (untuk Step 3 & Dashboard)."""

    model_config = ConfigDict(from_attributes=True)

    doc_id: str
    original_filename: str
    file_size_bytes: int
    page_count: int
    sha256_hash: str
    status: Literal["VALID", "REVOKED"]
    signed_at: datetime
    revoked_at: Optional[datetime] = None
    revoke_reason: Optional[str] = None
    verify_url: str
    download_url: str


class RevokeDocumentRequest(BaseModel):
    """Payload opsional saat mencabut tanda tangan dokumen."""

    reason: Optional[str] = Field(
        default=None,
        max_length=500,
        description="Alasan pencabutan tanda tangan",
    )


class CryptoDetailsResponse(BaseModel):
    """Detail teknis kriptografi yang ditampilkan di accordion verifikasi."""

    key_algorithm: str
    sha256_hash: str
    digital_signature: str
    public_key_pem: str


class PublicDocumentMetadataResponse(BaseModel):
    """Metadata dokumen publik saat mengakses tautan atau scan QR."""

    doc_id: str
    original_filename: str
    signer_name: str
    file_size_bytes: int
    page_count: int
    status: Literal["VALID", "REVOKED"]
    traffic_light: Literal["GREEN", "YELLOW"]
    headline: str
    message: str
    signed_at: datetime
    revoked_at: Optional[datetime] = None
    revoke_reason: Optional[str] = None
    crypto_details: CryptoDetailsResponse


class VerifyUploadResponse(BaseModel):
    """Hasil verifikasi file PDF yang diunggah pengguna."""

    traffic_light: Literal["GREEN", "YELLOW", "RED"]
    is_valid: bool
    status: Literal["VALID", "REVOKED", "INVALID"]
    headline: str
    message: str
    doc_id: Optional[str] = None
    original_filename: Optional[str] = None
    signer_name: Optional[str] = None
    signed_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    revoke_reason: Optional[str] = None
    uploaded_sha256: str
    crypto_details: Optional[CryptoDetailsResponse] = None
