"""Skema Pydantic untuk autentikasi pengguna."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegisterRequest(BaseModel):
    """Payload pendaftaran akun baru."""

    full_name: str = Field(..., min_length=2, max_length=120, description="Nama lengkap penanda tangan")
    email: EmailStr = Field(..., description="Alamat email aktif")
    password: str = Field(..., min_length=8, max_length=128, description="Kata sandi minimal 8 karakter")


class UserLoginRequest(BaseModel):
    """Payload login pengguna."""

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    """Data profil pengguna yang aman untuk dikirim ke frontend."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    full_name: str
    email: EmailStr
    key_algorithm: str
    public_key_pem: str
    created_at: datetime


class AuthTokenResponse(BaseModel):
    """Response setelah registrasi atau login berhasil."""

    access_token: str
    token_type: str = "bearer"
    user: UserResponse
