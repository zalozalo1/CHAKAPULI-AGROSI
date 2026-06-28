from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models.farm import Harvest, Land
from models.plant import Plant
from schemas.farming import HarvestCreate, HarvestUpdate, LandCreate, LandUpdate
from services.cadastral_service import CadastralParcel

GEORGIA_BOUNDS = {
    "north": 43.65,
    "south": 41.05,
    "west": 39.95,
    "east": 46.75,
}


class HarvestConflictError(ValueError):
    """Raised when a harvest already exists for the same crop and year."""


def clean_optional(value: str | None) -> str | None:
    if not value:
        return None
    return value.strip() or None


def lat_lon_to_map_position(latitude: float, longitude: float) -> tuple[float, float]:
    x = (longitude - GEORGIA_BOUNDS["west"]) / (GEORGIA_BOUNDS["east"] - GEORGIA_BOUNDS["west"])
    y = (GEORGIA_BOUNDS["north"] - latitude) / (GEORGIA_BOUNDS["north"] - GEORGIA_BOUNDS["south"])
    return min(0.96, max(0.04, x)), min(0.96, max(0.04, y))


async def list_user_lands(db: AsyncSession, user_id: str) -> list[Land]:
    result = await db.execute(select(Land).where(Land.user_id == user_id).order_by(Land.created_at))
    return list(result.scalars().all())


async def get_user_land(db: AsyncSession, user_id: str, land_id: str) -> Land | None:
    result = await db.execute(select(Land).where(Land.user_id == user_id, Land.id == land_id))
    return result.scalar_one_or_none()


async def get_user_land_by_cadastral_code(db: AsyncSession, user_id: str, cadastral_code: str) -> Land | None:
    result = await db.execute(
        select(Land).where(Land.user_id == user_id, Land.cadastral_code == cadastral_code)
    )
    return result.scalar_one_or_none()


async def create_user_land(db: AsyncSession, user_id: str, payload: LandCreate) -> Land:
    land = Land(user_id=user_id, **payload.model_dump(exclude_none=True))
    db.add(land)
    await db.commit()
    await db.refresh(land)
    return land


async def create_or_update_land_from_cadastral_parcel(
    db: AsyncSession,
    user_id: str,
    parcel: CadastralParcel,
) -> Land:
    land = await get_user_land_by_cadastral_code(db, user_id, parcel.cadastral_code)
    if not land:
        land = Land(user_id=user_id, map_x=0.5, map_y=0.5)
        db.add(land)

    land.name = parcel.name
    land.region_name = parcel.region_name
    land.cadastral_code = parcel.cadastral_code
    land.source = "maps.gov.ge"
    land.source_id = parcel.source_id
    land.source_url = parcel.source_url
    land.area_hectares = parcel.area_hectares
    land.longitude = parcel.longitude
    land.latitude = parcel.latitude
    land.boundary = parcel.boundary
    if parcel.latitude is not None and parcel.longitude is not None:
        land.map_x, land.map_y = lat_lon_to_map_position(parcel.latitude, parcel.longitude)
    land.notes = parcel.notes

    await db.commit()
    await db.refresh(land)
    return land


async def update_user_land(db: AsyncSession, land: Land, payload: LandUpdate) -> Land:
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(land, key, value)
    await db.commit()
    await db.refresh(land)
    return land


async def replace_user_lands(db: AsyncSession, user_id: str, payloads: list[LandCreate]) -> list[Land]:
    existing_lands = {land.id: land for land in await list_user_lands(db, user_id)}
    incoming_ids = {payload.id for payload in payloads if payload.id}

    if incoming_ids:
        await db.execute(
            delete(Harvest).where(Harvest.user_id == user_id, Harvest.land_id.not_in(incoming_ids))
        )
        await db.execute(delete(Land).where(Land.user_id == user_id, Land.id.not_in(incoming_ids)))
    else:
        await db.execute(delete(Harvest).where(Harvest.user_id == user_id))
        await db.execute(delete(Land).where(Land.user_id == user_id))

    for payload in payloads:
        data = payload.model_dump(exclude_none=True)
        land_id = data.pop("id", None)
        if land_id and land_id in existing_lands:
            land = existing_lands[land_id]
            for key, value in data.items():
                setattr(land, key, value)
            continue

        land = Land(user_id=user_id, **data)
        if land_id:
            land.id = land_id
        db.add(land)

    await db.commit()
    return await list_user_lands(db, user_id)


async def delete_user_land(db: AsyncSession, land: Land) -> None:
    await db.execute(delete(Harvest).where(Harvest.user_id == land.user_id, Harvest.land_id == land.id))
    await db.delete(land)
    await db.commit()


async def list_user_harvests(db: AsyncSession, user_id: str) -> list[Harvest]:
    result = await db.execute(
        select(Harvest)
        .options(selectinload(Harvest.land))
        .where(Harvest.user_id == user_id)
        .order_by(Harvest.created_at.desc())
    )
    return list(result.scalars().all())


async def get_user_harvest(db: AsyncSession, user_id: str, harvest_id: str) -> Harvest | None:
    result = await db.execute(
        select(Harvest)
        .options(selectinload(Harvest.land))
        .where(Harvest.user_id == user_id, Harvest.id == harvest_id)
    )
    return result.scalar_one_or_none()


async def create_user_harvest(db: AsyncSession, user_id: str, payload: HarvestCreate) -> Harvest:
    plant = await _get_plant_or_raise(db, payload.plant_id)
    if not payload.land_id:
        raise ValueError("Land is required.")
    await _ensure_user_land(db, user_id, payload.land_id)

    if await _find_crop_year(db, user_id, plant.id, payload.land_id, payload.year):
        raise HarvestConflictError("A harvest for this crop already exists for that year.")

    harvest = Harvest(
        user_id=user_id,
        land_id=payload.land_id,
        plant_id=plant.id,
        year=payload.year,
        crop_name=plant.name_en,
        crop_name_ka=plant.name_ka,
        emoji=plant.emoji,
        color=plant.color,
        area_hectares=payload.area_hectares,
        planted_date=payload.planted_date,
        expected_harvest_date=payload.expected_harvest_date,
        expected_yield=clean_optional(payload.expected_yield),
        actual_yield=clean_optional(payload.actual_yield),
        status=payload.status,
        notes=clean_optional(payload.notes),
    )
    db.add(harvest)
    await db.commit()
    return await get_user_harvest(db, user_id, harvest.id) or harvest


async def update_user_harvest(db: AsyncSession, user_id: str, harvest: Harvest, payload: HarvestUpdate) -> Harvest:
    data = payload.model_dump(exclude_unset=True)

    target_plant_id = data["plant_id"] if data.get("plant_id") else harvest.plant_id
    target_land_id = data["land_id"] if "land_id" in data else harvest.land_id
    target_year = data["year"] if data.get("year") else harvest.year
    if not target_land_id:
        raise ValueError("Land is required.")
    if await _find_crop_year(db, user_id, target_plant_id, target_land_id, target_year, exclude_id=harvest.id):
        raise HarvestConflictError("A harvest for this crop already exists for that year.")

    if "plant_id" in data and data["plant_id"] is not None:
        plant = await _get_plant_or_raise(db, data["plant_id"])
        harvest.plant_id = plant.id
        harvest.crop_name = plant.name_en
        harvest.crop_name_ka = plant.name_ka
        harvest.emoji = plant.emoji
        harvest.color = plant.color

    if "land_id" in data:
        if data["land_id"]:
            await _ensure_user_land(db, user_id, data["land_id"])
        harvest.land_id = data["land_id"]

    if data.get("year"):
        harvest.year = data["year"]

    for key in (
        "area_hectares",
        "planted_date",
        "expected_harvest_date",
        "expected_yield",
        "actual_yield",
        "status",
        "notes",
    ):
        if key not in data:
            continue
        value = data[key]
        if isinstance(value, str):
            value = value.strip() or None
        setattr(harvest, key, value)

    await db.commit()
    return await get_user_harvest(db, user_id, harvest.id) or harvest


async def delete_user_harvest(db: AsyncSession, harvest: Harvest) -> None:
    await db.delete(harvest)
    await db.commit()


async def _find_crop_year(
    db: AsyncSession,
    user_id: str,
    plant_id: str | None,
    land_id: str | None,
    year: int,
    exclude_id: str | None = None,
) -> Harvest | None:
    """Return an existing harvest for the same crop (plant + land) and year, if any.

    A crop is identified by the (plant_id, land_id) pair, so a NULL land must be
    matched explicitly rather than via equality.
    """
    stmt = select(Harvest).where(
        Harvest.user_id == user_id,
        Harvest.plant_id == plant_id,
        Harvest.year == year,
    )
    stmt = stmt.where(Harvest.land_id == land_id) if land_id else stmt.where(Harvest.land_id.is_(None))
    if exclude_id:
        stmt = stmt.where(Harvest.id != exclude_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def _get_plant_or_raise(db: AsyncSession, plant_id: str) -> Plant:
    plant = await db.get(Plant, plant_id)
    if not plant:
        raise ValueError("Plant not found.")
    return plant


async def _ensure_user_land(db: AsyncSession, user_id: str, land_id: str) -> None:
    land = await get_user_land(db, user_id, land_id)
    if not land:
        raise ValueError("Land not found.")
