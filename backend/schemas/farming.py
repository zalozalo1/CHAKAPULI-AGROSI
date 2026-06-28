from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field


HarvestStatus = Literal["planned", "growing", "harvested"]
Difficulty = Literal["easy", "medium", "hard"]


def _current_year() -> int:
    return datetime.now(timezone.utc).year


class PlantTipPublic(BaseModel):
    id: str
    text_en: str
    text_ka: str
    position: int

    model_config = {"from_attributes": True}


class PlantPublic(BaseModel):
    id: str
    name_en: str
    name_ka: str
    emoji: str
    category: str
    season_en: str
    season_ka: str
    difficulty: Difficulty
    water: str
    sunlight: str
    description_en: str
    description_ka: str
    color: str
    tips: list[PlantTipPublic]

    model_config = {"from_attributes": True}


class GeoPoint(BaseModel):
    longitude: float = Field(ge=-180, le=180)
    latitude: float = Field(ge=-90, le=90)


class LandBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    region_id: str | None = None
    region_name: str | None = Field(default=None, max_length=160)
    cadastral_code: str | None = Field(default=None, max_length=80)
    source: str | None = Field(default=None, max_length=80)
    source_id: str | None = Field(default=None, max_length=120)
    source_url: str | None = None
    area_hectares: float | None = Field(default=None, ge=0)
    map_x: float = Field(ge=0, le=1)
    map_y: float = Field(ge=0, le=1)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    boundary: list[GeoPoint] | None = None
    notes: str | None = Field(default=None, max_length=2000)


class LandCreate(LandBase):
    id: str | None = Field(default=None, max_length=80)


class LandUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    region_id: str | None = None
    region_name: str | None = Field(default=None, max_length=160)
    cadastral_code: str | None = Field(default=None, max_length=80)
    source: str | None = Field(default=None, max_length=80)
    source_id: str | None = Field(default=None, max_length=120)
    source_url: str | None = None
    area_hectares: float | None = Field(default=None, ge=0)
    map_x: float | None = Field(default=None, ge=0, le=1)
    map_y: float | None = Field(default=None, ge=0, le=1)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    boundary: list[GeoPoint] | None = None
    notes: str | None = Field(default=None, max_length=2000)


class LandReplaceRequest(BaseModel):
    lands: list[LandCreate]


class LandCadastralCreateRequest(BaseModel):
    cadastral_code: str = Field(min_length=4, max_length=80)


class LandCadastralPointRequest(BaseModel):
    longitude: float = Field(ge=-180, le=180)
    latitude: float = Field(ge=-90, le=90)


class LandCadastralPreview(BaseModel):
    cadastral_code: str
    name: str
    region_name: str | None = None
    source_id: str | None = None
    source_url: str | None = None
    area_hectares: float | None = None
    map_x: float
    map_y: float
    longitude: float | None = None
    latitude: float | None = None
    boundary: list[GeoPoint] | None = None
    notes: str | None = None


class LandPublic(BaseModel):
    id: str
    name: str
    region_id: str | None = None
    region_name: str | None = None
    cadastral_code: str | None = None
    source: str | None = None
    source_id: str | None = None
    source_url: str | None = None
    area_hectares: float | None = None
    map_x: float
    map_y: float
    longitude: float | None = None
    latitude: float | None = None
    boundary: list[GeoPoint] | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class HarvestCreate(BaseModel):
    plant_id: str
    land_id: str = Field(min_length=1)
    year: int = Field(default_factory=_current_year, ge=2000, le=2100)
    area_hectares: float | None = Field(default=None, ge=0)
    planted_date: date | None = None
    expected_harvest_date: date | None = None
    expected_yield: str | None = Field(default=None, max_length=160)
    actual_yield: str | None = Field(default=None, max_length=160)
    status: HarvestStatus = "planned"
    notes: str | None = Field(default=None, max_length=2000)


class HarvestUpdate(BaseModel):
    plant_id: str | None = None
    land_id: str | None = None
    year: int | None = Field(default=None, ge=2000, le=2100)
    area_hectares: float | None = Field(default=None, ge=0)
    planted_date: date | None = None
    expected_harvest_date: date | None = None
    expected_yield: str | None = Field(default=None, max_length=160)
    actual_yield: str | None = Field(default=None, max_length=160)
    status: HarvestStatus | None = None
    notes: str | None = Field(default=None, max_length=2000)


class HarvestPublic(BaseModel):
    id: str
    plant_id: str | None = None
    land_id: str
    land_name: str | None = None
    year: int
    crop_name: str
    crop_name_ka: str
    emoji: str
    color: str
    area_hectares: float | None = None
    planted_date: date | None = None
    expected_harvest_date: date | None = None
    expected_yield: str | None = None
    actual_yield: str | None = None
    status: HarvestStatus
    notes: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


def harvest_public_from_model(harvest) -> HarvestPublic:
    return HarvestPublic(
        id=harvest.id,
        plant_id=harvest.plant_id,
        land_id=harvest.land_id,
        land_name=harvest.land.name if harvest.land else None,
        year=harvest.year,
        crop_name=harvest.crop_name,
        crop_name_ka=harvest.crop_name_ka,
        emoji=harvest.emoji,
        color=harvest.color,
        area_hectares=harvest.area_hectares,
        planted_date=harvest.planted_date,
        expected_harvest_date=harvest.expected_harvest_date,
        expected_yield=harvest.expected_yield,
        actual_yield=harvest.actual_yield,
        status=harvest.status,
        notes=harvest.notes,
        created_at=harvest.created_at,
        updated_at=harvest.updated_at,
    )


class CropPublic(BaseModel):
    """A crop = one (plant, land) pair, with its per-year harvest history."""

    plant_id: str | None = None
    land_id: str
    land_name: str | None = None
    crop_name: str
    crop_name_ka: str
    emoji: str
    color: str
    current_year: int
    current: HarvestPublic | None = None
    records: list[HarvestPublic]


def crops_from_harvests(harvests) -> list[CropPublic]:
    """Group a flat list of harvests into crops keyed by (plant_id, land_id).

    Each crop carries every yearly record (newest first) plus a pointer to the
    record for the current year, so the client can show "this year" on top and
    past years as history.
    """
    this_year = _current_year()
    grouped: dict[tuple[str | None, str], list] = {}
    for harvest in harvests:
        grouped.setdefault((harvest.plant_id, harvest.land_id), []).append(harvest)

    crops: list[CropPublic] = []
    for records in grouped.values():
        records.sort(key=lambda h: h.year, reverse=True)
        latest = records[0]
        current = next((r for r in records if r.year == this_year), None)
        crops.append(
            CropPublic(
                plant_id=latest.plant_id,
                land_id=latest.land_id,
                land_name=latest.land.name if latest.land else None,
                crop_name=latest.crop_name,
                crop_name_ka=latest.crop_name_ka,
                emoji=latest.emoji,
                color=latest.color,
                current_year=this_year,
                current=harvest_public_from_model(current) if current else None,
                records=[harvest_public_from_model(r) for r in records],
            )
        )

    # Crops with activity this year first, then by most recent year.
    crops.sort(key=lambda c: (c.current is not None, c.records[0].year), reverse=True)
    return crops
