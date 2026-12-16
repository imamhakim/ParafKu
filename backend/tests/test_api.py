"""Pengujian menyeluruh alur autentikasi, penyegelan PDF, verifikasi, dan pencabutan."""

import hashlib
import io
from pathlib import Path

import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Menyiapkan database SQLite terisolasi dan storage sementara per test."""
    test_db_path = tmp_path / "test_parafku.db"
    test_storage_dir = tmp_path / "signed_pdfs"
    test_storage_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setattr(settings, "STORAGE_DIR", test_storage_dir)

    test_engine = create_engine(
        f"sqlite:///{test_db_path.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    test_engine.dispose()


def _create_sample_pdf_bytes(num_pages: int = 2) -> bytes:
    """Membuat PDF contoh berjumlah N halaman menggunakan PyMuPDF."""
    doc = fitz.open()
    for idx in range(num_pages):
        page = doc.new_page(width=595, height=842)  # A4
        page.insert_text((72, 100), f"Dokumen Uji ParafKu - Halaman {idx + 1}", fontsize=16)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _create_sample_signature_png() -> bytes:
    """Membuat gambar PNG transparan sederhana sebagai tanda tangan uji."""
    img = Image.new("RGBA", (300, 120), (0, 0, 0, 0))
    for x in range(30, 270):
        y = 60 + int(20 * ((x % 40) / 40 - 0.5))
        for dy in range(-2, 3):
            img.putpixel((x, y + dy), (15, 23, 42, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_full_signing_verification_and_revocation_flow(client: TestClient):
    """Menguji seluruh siklus hidup: daftar -> login -> sign -> download -> verify -> tamper -> revoke."""
    # 1. Health check
    health_res = client.get("/api/health")
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "ok"

    # 2. Register pengguna pertama
    reg_res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Budi Santoso",
            "email": "budi@example.com",
            "password": "PasswordKuat123",
        },
    )
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert "access_token" in reg_data
    assert "encrypted_private_key" not in reg_data["user"]
    assert "password_hash" not in reg_data["user"]
    assert "BEGIN PUBLIC KEY" in reg_data["user"]["public_key_pem"]

    # Duplikat email ditolak
    dup_res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Budi Duplikat",
            "email": "BUDI@example.com",
            "password": "PasswordKuat123",
        },
    )
    assert dup_res.status_code == 409

    # 3. Login gagal dan berhasil
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "budi@example.com", "password": "salah"},
    )
    assert bad_login.status_code == 401

    login_res = client.post(
        "/api/auth/login",
        json={"email": "budi@example.com", "password": "PasswordKuat123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["full_name"] == "Budi Santoso"

    # 4. Pembubuhan tanda tangan pada halaman 2 PDF
    sample_pdf = _create_sample_pdf_bytes(num_pages=2)
    sample_sig = _create_sample_signature_png()
    placement_json = (
        '{"signature":{"page_number":2,"x_percent":55,"y_percent":70,"width_percent":25,"height_percent":10},'
        '"qr_code":{"page_number":2,"x_percent":10,"y_percent":70,"width_percent":14,"height_percent":10},'
        '"signature_mode":"draw"}'
    )

    sign_res = client.post(
        "/api/documents/sign",
        headers=headers,
        data={"placement": placement_json},
        files={
            "pdf_file": ("Kontrak_Kerja.pdf", sample_pdf, "application/pdf"),
            "signature_image": ("ttd.png", sample_sig, "image/png"),
        },
    )
    assert sign_res.status_code == 201
    signed_meta = sign_res.json()
    doc_id = signed_meta["doc_id"]
    assert signed_meta["status"] == "VALID"
    assert signed_meta["page_count"] == 2
    assert signed_meta["original_filename"] == "Kontrak_Kerja.pdf"

    # 5. Unduh ulang file PDF bertanda tangan
    dl_res = client.get(f"/api/documents/{doc_id}/download", headers=headers)
    assert dl_res.status_code == 200
    assert dl_res.headers["content-type"] == "application/pdf"
    downloaded_bytes = dl_res.content
    assert hashlib.sha256(downloaded_bytes).hexdigest() == signed_meta["sha256_hash"]

    # Pastikan gambar tanda tangan & QR tertempel pada halaman 2
    with fitz.open(stream=downloaded_bytes, filetype="pdf") as verified_pdf:
        assert verified_pdf.page_count == 2
        assert len(verified_pdf[1].get_images()) == 2

    # 6. Verifikasi publik via doc_id (tanpa login)
    pub_meta_res = client.get(f"/api/verify/{doc_id}")
    assert pub_meta_res.status_code == 200
    pub_meta = pub_meta_res.json()
    assert pub_meta["traffic_light"] == "GREEN"
    assert pub_meta["signer_name"] == "Budi Santoso"
    assert pub_meta["crypto_details"]["sha256_hash"] == signed_meta["sha256_hash"]

    # 7a. Verifikasi upload PDF asli -> HIJAU
    verify_ok_res = client.post(
        "/api/verify/upload",
        files={"pdf_file": ("Kontrak_Kerja.pdf", downloaded_bytes, "application/pdf")},
    )
    assert verify_ok_res.status_code == 200
    verify_ok = verify_ok_res.json()
    assert verify_ok["traffic_light"] == "GREEN"
    assert verify_ok["is_valid"] is True
    assert verify_ok["status"] == "VALID"

    # 7b. Modifikasi 1 bit pada PDF -> MERAH
    tampered_bytes = bytearray(downloaded_bytes)
    tampered_bytes[-10] ^= 0x01
    verify_tampered_res = client.post(
        "/api/verify/upload",
        data={"expected_doc_id": doc_id},
        files={"pdf_file": ("Kontrak_Kerja_Edited.pdf", bytes(tampered_bytes), "application/pdf")},
    )
    assert verify_tampered_res.status_code == 200
    verify_tampered = verify_tampered_res.json()
    assert verify_tampered["traffic_light"] == "RED"
    assert verify_tampered["is_valid"] is False
    assert verify_tampered["status"] == "INVALID"

    # 7c. PDF yang belum pernah ditandatangani -> MERAH
    verify_unregistered = client.post(
        "/api/verify/upload",
        files={"pdf_file": ("Asli_Belum_TTD.pdf", sample_pdf, "application/pdf")},
    )
    assert verify_unregistered.status_code == 200
    assert verify_unregistered.json()["traffic_light"] == "RED"

    # 8. Pengguna lain tidak boleh mencabut dokumen milik Budi
    other_reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Ani Wijaya",
            "email": "ani@example.com",
            "password": "PasswordAni123",
        },
    )
    other_headers = {"Authorization": f"Bearer {other_reg.json()['access_token']}"}
    forbidden_revoke = client.post(f"/api/documents/{doc_id}/revoke", headers=other_headers)
    assert forbidden_revoke.status_code == 404

    # 9. Budi mencabut tanda tangan -> status menjadi KUNING saat diverifikasi
    revoke_res = client.post(
        f"/api/documents/{doc_id}/revoke",
        headers=headers,
        json={"reason": "Terdapat revisi pasal pada perjanjian."},
    )
    assert revoke_res.status_code == 200
    assert revoke_res.json()["status"] == "REVOKED"

    verify_revoked_res = client.post(
        "/api/verify/upload",
        files={"pdf_file": ("Kontrak_Kerja.pdf", downloaded_bytes, "application/pdf")},
    )
    assert verify_revoked_res.status_code == 200
    verify_revoked = verify_revoked_res.json()
    assert verify_revoked["traffic_light"] == "YELLOW"
    assert verify_revoked["is_valid"] is False
    assert verify_revoked["status"] == "REVOKED"
    assert verify_revoked["revoke_reason"] == "Terdapat revisi pasal pada perjanjian."

    # 10. Dashboard riwayat dokumen Budi
    list_res = client.get("/api/documents", headers=headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["doc_id"] == doc_id


def test_signing_and_verification_edge_cases(client: TestClient):
    """Menguji penolakan PDF tidak valid, nomor halaman melebihi batas, dan doc_id tidak dikenal."""
    reg_res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Citra Lestari",
            "email": "citra@example.com",
            "password": "PasswordCitra123",
        },
    )
    assert reg_res.status_code == 201
    headers = {"Authorization": f"Bearer {reg_res.json()['access_token']}"}

    sample_pdf = _create_sample_pdf_bytes(num_pages=1)
    sample_sig = _create_sample_signature_png()

    # Halaman tanda tangan ke-2 padahal PDF hanya 1 halaman
    bad_page_res = client.post(
        "/api/documents/sign",
        headers=headers,
        data={
            "placement": (
                '{"signature":{"page_number":2,"x_percent":50,"y_percent":50,"width_percent":20,"height_percent":10},'
                '"qr_code":{"page_number":1,"x_percent":10,"y_percent":10,"width_percent":12,"height_percent":12}}'
            )
        },
        files={
            "pdf_file": ("satu_halaman.pdf", sample_pdf, "application/pdf"),
            "signature_image": ("ttd.png", sample_sig, "image/png"),
        },
    )
    assert bad_page_res.status_code == 400

    # File bukan PDF ditolak dengan pesan jelas
    not_pdf_res = client.post(
        "/api/documents/sign",
        headers=headers,
        data={
            "placement": (
                '{"signature":{"page_number":1,"x_percent":50,"y_percent":50,"width_percent":20,"height_percent":10},'
                '"qr_code":{"page_number":1,"x_percent":10,"y_percent":10,"width_percent":12,"height_percent":12}}'
            )
        },
        files={
            "pdf_file": ("bukan_pdf.pdf", b"ini bukan konten pdf", "application/pdf"),
            "signature_image": ("ttd.png", sample_sig, "image/png"),
        },
    )
    assert not_pdf_res.status_code == 400

    # Verifikasi doc_id tidak terdaftar -> 404
    missing_doc = client.get("/api/verify/tidak-ada-123")
    assert missing_doc.status_code == 404

