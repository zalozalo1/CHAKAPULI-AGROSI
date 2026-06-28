import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database.database import Base


def uuid_str() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def current_year() -> int:
    return utc_now().year


class Land(Base):
    __tablename__ = "lands"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    region_id: Mapped[str | None] = mapped_column(
        ForeignKey("georgian_regions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    region_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    cadastral_code: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    source: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    area_hectares: Mapped[float | None] = mapped_column(Float, nullable=True)
    map_x: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    map_y: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    boundary: Mapped[list[dict[str, float]] | None] = mapped_column(JSON, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship("User", back_populates="lands")
    harvests: Mapped[list["Harvest"]] = relationship("Harvest", back_populates="land", cascade="all, delete-orphan")


class Harvest(Base):
    __tablename__ = "harvests"
    __table_args__ = (
        UniqueConstraint("user_id", "plant_id", "land_id", "year", name="uq_harvest_crop_year"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    land_id: Mapped[str] = mapped_column(ForeignKey("lands.id", ondelete="CASCADE"), nullable=False, index=True)
    plant_id: Mapped[str | None] = mapped_column(ForeignKey("plants.id", ondelete="SET NULL"), nullable=True, index=True)
    year: Mapped[int] = mapped_column(Integer, nullable=False, default=current_year, index=True)
    crop_name: Mapped[str] = mapped_column(String(160), nullable=False)
    crop_name_ka: Mapped[str] = mapped_column(String(160), nullable=False)
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)
    color: Mapped[str] = mapped_column(String(16), nullable=False)
    area_hectares: Mapped[float | None] = mapped_column(Float, nullable=True)
    planted_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expected_harvest_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expected_yield: Mapped[str | None] = mapped_column(String(160), nullable=True)
    actual_yield: Mapped[str | None] = mapped_column(String(160), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="planned")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship("User", back_populates="harvests")
    land: Mapped[Land | None] = relationship("Land", back_populates="harvests")
    plant: Mapped["Plant | None"] = relationship("Plant")
