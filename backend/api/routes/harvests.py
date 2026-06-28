from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from core.dependencies import get_current_user
from crud.farming import (
    HarvestConflictError,
    create_user_harvest,
    delete_user_harvest,
    get_user_harvest,
    list_user_harvests,
    update_user_harvest,
)
from database.database import get_db
from models.user import User
from schemas.farming import (
    CropPublic,
    HarvestCreate,
    HarvestPublic,
    HarvestUpdate,
    crops_from_harvests,
    harvest_public_from_model,
)


router = APIRouter(prefix="/harvests", tags=["harvests"])


@router.get("", response_model=list[HarvestPublic])
async def get_harvests(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[HarvestPublic]:
    harvests = await list_user_harvests(db, current_user.id)
    return [harvest_public_from_model(harvest) for harvest in harvests]


@router.get("/crops", response_model=list[CropPublic])
async def get_crops(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CropPublic]:
    harvests = await list_user_harvests(db, current_user.id)
    return crops_from_harvests(harvests)


@router.post("", response_model=HarvestPublic, status_code=status.HTTP_201_CREATED)
async def create_harvest(
    payload: HarvestCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> HarvestPublic:
    try:
        harvest = await create_user_harvest(db, current_user.id, payload)
    except HarvestConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return harvest_public_from_model(harvest)


@router.patch("/{harvest_id}", response_model=HarvestPublic)
async def update_harvest(
    harvest_id: str,
    payload: HarvestUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> HarvestPublic:
    harvest = await get_user_harvest(db, current_user.id, harvest_id)
    if not harvest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Harvest not found.")
    try:
        harvest = await update_user_harvest(db, current_user.id, harvest, payload)
    except HarvestConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return harvest_public_from_model(harvest)


@router.delete("/{harvest_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_harvest(
    harvest_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    harvest = await get_user_harvest(db, current_user.id, harvest_id)
    if not harvest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Harvest not found.")
    await delete_user_harvest(db, harvest)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
