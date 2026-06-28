import os
import tempfile

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from core.dependencies import get_current_user
from crud.discussions import (
    create_discussion_comment,
    create_discussion_post,
    get_discussion_comment,
    get_discussion_post,
    list_discussion_posts,
    set_comment_reaction,
    set_post_reaction,
)
from database.database import get_db
from models.user import User
from schemas.discussions import (
    DiscussionCommentCreate,
    DiscussionPostPublic,
    ReactionRequest,
    discussion_post_public_from_model,
)
from services.cloudinary_service import (
    CloudinaryConfigError,
    CloudinaryUploadError,
    upload_discussion_image,
)

router = APIRouter(prefix="/discussions", tags=["discussions"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024
_IMAGE_SUFFIXES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
}


async def _require_post(db: AsyncSession, post_id: str):
    post = await get_discussion_post(db, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return post


async def _upload_optional_image(image: UploadFile | None, user_id: str):
    if image is None:
        return None

    content_type = (image.content_type or "").lower()
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file must be an image.")

    contents = await image.read()
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image is too large (max 10 MB).",
        )

    suffix = _IMAGE_SUFFIXES.get(content_type, ".jpg")
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        tmp.write(contents)
        tmp.close()
        try:
            return await upload_discussion_image(tmp.name, user_id)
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


@router.get("/posts", response_model=list[DiscussionPostPublic])
async def get_posts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DiscussionPostPublic]:
    posts = await list_discussion_posts(db)
    return [discussion_post_public_from_model(post, current_user.id) for post in posts]


@router.get("/posts/{post_id}", response_model=DiscussionPostPublic)
async def get_post(
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiscussionPostPublic:
    post = await _require_post(db, post_id)
    return discussion_post_public_from_model(post, current_user.id)


@router.post("/posts", response_model=DiscussionPostPublic, status_code=status.HTTP_201_CREATED)
async def create_post(
    text: str = Form(default=""),
    region: str | None = Form(default=None),
    image: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiscussionPostPublic:
    value = text.strip()
    if not value and image is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Post text or image is required.")

    upload_result = await _upload_optional_image(image, current_user.id)
    post = await create_discussion_post(
        db,
        current_user,
        text=value,
        region_name=region,
        image_url=upload_result.secure_url if upload_result else None,
        image_public_id=upload_result.public_id if upload_result else None,
    )
    return discussion_post_public_from_model(post, current_user.id)


@router.post("/posts/{post_id}/comments", response_model=DiscussionPostPublic, status_code=status.HTTP_201_CREATED)
async def add_comment(
    post_id: str,
    payload: DiscussionCommentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiscussionPostPublic:
    post = await _require_post(db, post_id)
    try:
        await create_discussion_comment(db, current_user, post, payload.text, payload.parent_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    refreshed = await _require_post(db, post_id)
    return discussion_post_public_from_model(refreshed, current_user.id)


@router.post("/posts/{post_id}/reactions", response_model=DiscussionPostPublic)
async def react_to_post(
    post_id: str,
    payload: ReactionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiscussionPostPublic:
    await _require_post(db, post_id)
    await set_post_reaction(db, current_user.id, post_id, payload.reaction_type)
    post = await _require_post(db, post_id)
    return discussion_post_public_from_model(post, current_user.id)


@router.post("/comments/{comment_id}/reactions", response_model=DiscussionPostPublic)
async def react_to_comment(
    comment_id: str,
    payload: ReactionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiscussionPostPublic:
    comment = await get_discussion_comment(db, comment_id)
    if not comment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")
    await set_comment_reaction(db, current_user.id, comment_id, payload.reaction_type)
    post = await _require_post(db, comment.post_id)
    return discussion_post_public_from_model(post, current_user.id)
