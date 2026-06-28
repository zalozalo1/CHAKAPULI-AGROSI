import uuid

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from database.database import Base


def uuid_str() -> str:
    return str(uuid.uuid4())


class GeorgianRegion(Base):
    __tablename__ = "georgian_regions"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    name_en: Mapped[str] = mapped_column(String, nullable=False, unique=True, index=True)
    name_ka: Mapped[str] = mapped_column(String, nullable=False)
    aliases: Mapped[str | None] = mapped_column(Text, nullable=True)
    climate: Mapped[str | None] = mapped_column(Text, nullable=True)
    soil_types: Mapped[str | None] = mapped_column(Text, nullable=True)
    avg_temp_c: Mapped[str | None] = mapped_column(String, nullable=True)
    annual_rainfall_mm: Mapped[str | None] = mapped_column(String, nullable=True)
    primary_crops: Mapped[str | None] = mapped_column(Text, nullable=True)
    agricultural_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    common_risks: Mapped[str | None] = mapped_column(Text, nullable=True)
