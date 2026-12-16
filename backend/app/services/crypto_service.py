"""Layanan kriptografi asimetris Ed25519, enkripsi kunci Fernet, dan hashing SHA-256."""

import base64
import hashlib

from cryptography.exceptions import InvalidSignature
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

from app.config import settings


def _get_fernet() -> Fernet:
    """Menginisialisasi instance Fernet dari KEY_ENCRYPTION_SECRET."""
    raw_secret = settings.KEY_ENCRYPTION_SECRET.strip().encode("utf-8")
    try:
        return Fernet(raw_secret)
    except ValueError:
        # Fallback aman jika secret di .env belum berformat 32-byte url-safe base64.
        derived_key = base64.urlsafe_b64encode(hashlib.sha256(raw_secret).digest())
        return Fernet(derived_key)


def generate_ed25519_keypair() -> tuple[str, str]:
    """
    Membuat pasangan kunci Ed25519 baru.

    Mengembalikan tuple `(public_key_pem, encrypted_private_key)` di mana
    kunci privat langsung dienkripsi menggunakan Fernet sebelum disimpan ke database.
    """
    private_key = Ed25519PrivateKey.generate()
    public_key = private_key.public_key()

    private_pem_bytes = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    public_pem = public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")

    encrypted_private_key = _get_fernet().encrypt(private_pem_bytes).decode("utf-8")
    return public_pem, encrypted_private_key


def compute_sha256(data: bytes) -> tuple[str, bytes]:
    """Menghitung hash SHA-256 dan mengembalikan `(hex_digest, raw_digest_bytes)`."""
    digest_obj = hashlib.sha256(data)
    return digest_obj.hexdigest(), digest_obj.digest()


def sign_sha256_digest(digest_bytes: bytes, encrypted_private_key: str) -> str:
    """
    Mendekripsi kunci privat pengguna di memori dan menandatangani digest SHA-256.

    Mengembalikan tanda tangan Ed25519 dalam format string Base64.
    """
    try:
        private_pem_bytes = _get_fernet().decrypt(encrypted_private_key.encode("utf-8"))
    except InvalidToken as exc:
        raise ValueError("Gagal mendekripsi kunci privat penanda tangan.") from exc

    private_key = serialization.load_pem_private_key(private_pem_bytes, password=None)
    if not isinstance(private_key, Ed25519PrivateKey):
        raise ValueError("Jenis kunci privat tidak sesuai (harus Ed25519).")

    signature_bytes = private_key.sign(digest_bytes)
    return base64.b64encode(signature_bytes).decode("ascii")


def verify_sha256_digest(
    digest_bytes: bytes,
    signature_b64: str,
    public_key_pem: str,
) -> bool:
    """
    Memverifikasi tanda tangan Ed25519 terhadap digest SHA-256 menggunakan public key.

    Mengembalikan True hanya jika tanda tangan cocok secara matematis; False jika gagal.
    """
    try:
        public_key = serialization.load_pem_public_key(public_key_pem.encode("utf-8"))
        if not isinstance(public_key, Ed25519PublicKey):
            return False
        signature_bytes = base64.b64decode(signature_b64.encode("ascii"), validate=True)
        public_key.verify(signature_bytes, digest_bytes)
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False
