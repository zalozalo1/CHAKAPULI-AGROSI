from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from core.dependencies import get_current_user
from crud.farming import (
    create_or_update_land_from_cadastral_parcel,
    create_user_land,
    delete_user_land,
    get_user_land,
    lat_lon_to_map_position,
    list_user_lands,
    replace_user_lands,
    update_user_land,
)
from database.database import get_db
from models.user import User
from schemas.farming import (
    LandCadastralCreateRequest,
    LandCadastralPointRequest,
    LandCadastralPreview,
    LandCreate,
    LandPublic,
    LandReplaceRequest,
    LandUpdate,
)
from services.cadastral_service import (
    is_valid_cadastral_code,
    lookup_cadastral_parcel,
    lookup_cadastral_parcel_at_point,
    normalize_cadastral_code,
)


router = APIRouter(prefix="/lands", tags=["lands"])


def cadastral_preview_from_parcel(parcel) -> LandCadastralPreview:
    map_x, map_y = 0.5, 0.5
    if parcel.latitude is not None and parcel.longitude is not None:
        map_x, map_y = lat_lon_to_map_position(parcel.latitude, parcel.longitude)

    return LandCadastralPreview(
        cadastral_code=parcel.cadastral_code,
        name=parcel.name,
        region_name=parcel.region_name,
        source_id=parcel.source_id,
        source_url=parcel.source_url,
        area_hectares=parcel.area_hectares,
        map_x=map_x,
        map_y=map_y,
        longitude=parcel.longitude,
        latitude=parcel.latitude,
        boundary=parcel.boundary,
        notes=parcel.notes,
    )


@router.get("", response_model=list[LandPublic])
async def get_lands(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[LandPublic]:
    return await list_user_lands(db, current_user.id)


@router.put("", response_model=list[LandPublic])
async def replace_lands(
    payload: LandReplaceRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[LandPublic]:
    return await replace_user_lands(db, current_user.id, payload.lands)


@router.post("", response_model=LandPublic, status_code=status.HTTP_201_CREATED)
async def create_land(
    payload: LandCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandPublic:
    return await create_user_land(db, current_user.id, payload)


@router.post("/cadastral", response_model=LandPublic, status_code=status.HTTP_201_CREATED)
async def create_land_from_cadastral_code(
    payload: LandCadastralCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandPublic:
    cadastral_code = normalize_cadastral_code(payload.cadastral_code)
    if not cadastral_code or not is_valid_cadastral_code(cadastral_code):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cadastral code format is invalid.")

    parcel = await lookup_cadastral_parcel(cadastral_code)
    if not parcel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cadastral land was not found.")

    return await create_or_update_land_from_cadastral_parcel(db, current_user.id, parcel)


@router.post("/cadastral/preview-point", response_model=LandCadastralPreview)
async def preview_land_from_cadastral_point(
    payload: LandCadastralPointRequest,
    current_user: User = Depends(get_current_user),
) -> LandCadastralPreview:
    parcel = await lookup_cadastral_parcel_at_point(payload.longitude, payload.latitude)
    if not parcel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cadastral land was not found at this point.")
    return cadastral_preview_from_parcel(parcel)


@router.post("/cadastral/point", response_model=LandPublic, status_code=status.HTTP_201_CREATED)
async def create_land_from_cadastral_point(
    payload: LandCadastralPointRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandPublic:
    parcel = await lookup_cadastral_parcel_at_point(payload.longitude, payload.latitude)
    if not parcel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cadastral land was not found at this point.")

    return await create_or_update_land_from_cadastral_parcel(db, current_user.id, parcel)


@router.patch("/{land_id}", response_model=LandPublic)
async def update_land(
    land_id: str,
    payload: LandUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandPublic:
    land = await get_user_land(db, current_user.id, land_id)
    if not land:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Land not found.")
    return await update_user_land(db, land, payload)


@router.delete("/{land_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_land(
    land_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    land = await get_user_land(db, current_user.id, land_id)
    if not land:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Land not found.")
    await delete_user_land(db, land)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
