from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from crud.plants import get_plant, list_plants
from database.database import get_db
from schemas.farming import PlantPublic


router = APIRouter(prefix="/plants", tags=["plants"])


@router.get("", response_model=list[PlantPublic])
async def get_plants(db: AsyncSession = Depends(get_db)) -> list[PlantPublic]:
    return await list_plants(db)


@router.get("/{plant_id}", response_model=PlantPublic)
async def get_plant_detail(plant_id: str, db: AsyncSession = Depends(get_db)) -> PlantPublic:
    plant = await get_plant(db, plant_id)
    if not plant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plant not found.")
    return plant
