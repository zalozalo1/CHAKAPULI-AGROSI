import os
import tempfile

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from core.dependencies import get_current_user
from crud.users import ensure_user_profile_and_settings, update_user_avatar, update_user_profile, update_user_settings
from database.database import get_db
from models.user import User
from schemas.account import (
    AccountPublic,
    ProfileUpdateRequest,
    SettingsUpdateRequest,
    account_public_from_user,
)
from services.cloudinary_service import (
    CloudinaryConfigError,
    CloudinaryUploadError,
    upload_profile_image,
)


router = APIRouter(prefix="/users", tags=["users"])

MAX_AVATAR_BYTES = 5 * 1024 * 1024
_AVATAR_SUFFIXES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
}


async def _upload_avatar_image(image: UploadFile, user_id: str):
    content_type = (image.content_type or "").lower()
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file must be an image.")

    contents = await image.read()
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty.")
    if len(contents) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image is too large (max 5 MB).",
        )

    suffix = _AVATAR_SUFFIXES.get(content_type, ".jpg")
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        tmp.write(contents)
        tmp.close()
        try:
            return await upload_profile_image(tmp.name, user_id)
        except CloudinaryConfigError as exc:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc
        except CloudinaryUploadError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Image upload failed. Please try again.",
            ) from exc
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


@router.get("/me", response_model=AccountPublic)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AccountPublic:
    user = await ensure_user_profile_and_settings(db, current_user)
    return account_public_from_user(user)


@router.patch("/me/profile", response_model=AccountPublic)
async def update_me_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AccountPublic:
    user = await update_user_profile(db, current_user, **payload.model_dump(exclude_unset=True))
    return account_public_from_user(user)


@router.post("/me/avatar", response_model=AccountPublic)
async def update_me_avatar(
    avatar: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AccountPublic:
    upload_result = await _upload_avatar_image(avatar, current_user.id)
    user = await update_user_avatar(db, current_user, upload_result.secure_url)
    return account_public_from_user(user)


@router.patch("/me/settings", response_model=AccountPublic)
async def update_me_settings(
    payload: SettingsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AccountPublic:
    user = await update_user_settings(db, current_user, **payload.model_dump(exclude_unset=True))
    return account_public_from_user(user)
