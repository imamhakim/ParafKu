"""Model ORM untuk pengguna dan pasangan kunci kriptografi."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    """Mengembalikan waktu UTC saat ini."""
    return datetime.now(timezone.utc)


class User(Base):
    """Representasi pengguna terdaftar beserta pasangan kunci Ed25519."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    public_key_pem: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_private_key: Mapped[str] = mapped_column(Text, nullable=False)
    key_algorithm: Mapped[str] = mapped_column(String(32), nullable=False, default="Ed25519")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    documents: Mapped[list["SignedDocument"]] = relationship(
        "SignedDocument",
        back_populates="signer",
        cascade="all, delete-orphan",
    )
