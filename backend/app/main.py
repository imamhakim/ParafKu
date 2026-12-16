"""Titik masuk utama (entrypoint) aplikasi FastAPI ParafKu."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine
from app.models import SignedDocument, User  # noqa: F401 - memastikan model terdaftar di metadata
from app.routers import auth, documents, verify


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Menyiapkan direktori penyimpanan dan tabel database saat server dimulai."""
    settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "API layanan pembubuhan dan verifikasi tanda tangan digital "
        "berbasis kriptografi asimetris Ed25519 dan penyegelan PDF."
    ),
    lifespan=lifespan,
)

# Konfigurasi CORS agar frontend Next.js dapat mengakses API dengan aman.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(verify.router)


@app.get("/api/health", tags=["Sistem"])
def health_check() -> dict[str, str]:
    """Memeriksa status kesiapan layanan backend."""
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
    }
