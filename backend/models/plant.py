import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database.database import Base


def uuid_str() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Plant(Base):
    __tablename__ = "plants"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name_en: Mapped[str] = mapped_column(String(160), nullable=False)
    name_ka: Mapped[str] = mapped_column(String(160), nullable=False)
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    season_en: Mapped[str] = mapped_column(String(160), nullable=False)
    season_ka: Mapped[str] = mapped_column(String(160), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(16), nullable=False)
    water: Mapped[str] = mapped_column(String(80), nullable=False)
    sunlight: Mapped[str] = mapped_column(String(80), nullable=False)
    description_en: Mapped[str] = mapped_column(Text, nullable=False)
    description_ka: Mapped[str] = mapped_column(Text, nullable=False)
    color: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    tips: Mapped[list["PlantTip"]] = relationship(
        "PlantTip",
        back_populates="plant",
        cascade="all, delete-orphan",
        order_by="PlantTip.position",
    )


class PlantTip(Base):
    __tablename__ = "plant_tips"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    plant_id: Mapped[str] = mapped_column(ForeignKey("plants.id", ondelete="CASCADE"), nullable=False, index=True)
    text_en: Mapped[str] = mapped_column(Text, nullable=False)
    text_ka: Mapped[str] = mapped_column(Text, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)

    plant: Mapped[Plant] = relationship("Plant", back_populates="tips")
