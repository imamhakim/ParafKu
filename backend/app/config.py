"""Konfigurasi dasar aplikasi FastAPI ParafKu."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Pengaturan aplikasi yang dimuat dari environment variables atau file .env."""

    APP_NAME: str = "ParafKu API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'parafku.db').as_posix()}"

    JWT_SECRET_KEY: str = "dev-secret-key-ubah-di-produksi-minimal-32-karakter"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 jam

    # Kunci Fernet default hanya untuk pengembangan lokal; wajib diganti via .env di produksi.
    KEY_ENCRYPTION_SECRET: str = "ZmDfcTF7_60GrrY167zsiPd67pEvs0aGOv2oasOM1Pg="

    FRONTEND_URL: str = "http://localhost:3000"
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    STORAGE_DIR: Path = BASE_DIR / "storage" / "signed_pdfs"
    MAX_PDF_SIZE_MB: int = 15

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, value: str | List[str]) -> List[str]:
        """Mengonversi string dipisahkan koma dari .env menjadi list origin CORS."""
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("STORAGE_DIR", mode="before")
    @classmethod
    def resolve_storage_dir(cls, value: str | Path) -> Path:
        """Memastikan path direktori penyimpanan selalu absolut terhadap folder backend."""
        path = Path(value)
        if not path.is_absolute():
            path = (BASE_DIR / path).resolve()
        return path


@lru_cache
def get_settings() -> Settings:
    """Mengembalikan instance konfigurasi yang di-cache."""
    return Settings()


settings = get_settings()
