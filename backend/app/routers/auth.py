"""Router autentikasi: registrasi akun, login JWT, dan profil pengguna aktif."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.database import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthTokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.services.crypto_service import generate_ed25519_keypair

router = APIRouter(prefix="/api/auth", tags=["Autentikasi"])


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Daftar pengguna baru dan buat pasangan kunci Ed25519 otomatis",
)
def register(payload: UserRegisterRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Mendaftarkan akun baru sekaligus membangkitkan pasangan kunci Ed25519 di server."""
    normalized_email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email sudah terdaftar. Silakan masuk menggunakan akun Anda.",
        )

    public_key_pem, encrypted_private_key = generate_ed25519_keypair()

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        public_key_pem=public_key_pem,
        encrypted_private_key=encrypted_private_key,
        key_algorithm="Ed25519",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id)
    return AuthTokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    summary="Masuk ke akun dan dapatkan token JWT",
)
def login(payload: UserLoginRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Memverifikasi email dan kata sandi lalu mengembalikan akses token JWT."""
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()

    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email atau kata sandi tidak sesuai.",
        )

    token = create_access_token(subject=user.id)
    return AuthTokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Ambil profil pengguna yang sedang masuk",
)
def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    """Mengembalikan informasi profil pengguna aktif tanpa kunci privat."""
    return UserResponse.model_validate(current_user)
