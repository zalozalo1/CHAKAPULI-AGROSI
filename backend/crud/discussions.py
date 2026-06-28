from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models.discussion import (
    DiscussionComment,
    DiscussionCommentReaction,
    DiscussionPost,
    DiscussionPostReaction,
)
from models.user import User


POST_LOADS = (
    selectinload(DiscussionPost.user),
    selectinload(DiscussionPost.reactions),
    selectinload(DiscussionPost.comments).selectinload(DiscussionComment.user),
    selectinload(DiscussionPost.comments).selectinload(DiscussionComment.reactions),
)


async def list_discussion_posts(db: AsyncSession) -> list[DiscussionPost]:
    result = await db.execute(
        select(DiscussionPost)
        .options(*POST_LOADS)
        .order_by(DiscussionPost.created_at.desc())
    )
    return list(result.scalars().unique().all())


async def get_discussion_post(db: AsyncSession, post_id: str) -> DiscussionPost | None:
    result = await db.execute(
        select(DiscussionPost)
        .options(*POST_LOADS)
        .where(DiscussionPost.id == post_id)
        .execution_options(populate_existing=True)
    )
    return result.scalars().unique().one_or_none()


async def create_discussion_post(
    db: AsyncSession,
    user: User,
    text: str,
    region_name: str | None = None,
    image_url: str | None = None,
    image_public_id: str | None = None,
) -> DiscussionPost:
    post = DiscussionPost(
        user_id=user.id,
        author_name=user.name,
        region_name=region_name.strip() if region_name and region_name.strip() else None,
        text=text.strip(),
        image_url=image_url,
        image_public_id=image_public_id,
    )
    db.add(post)
    await db.commit()
    return await get_discussion_post(db, post.id) or post


async def get_discussion_comment(db: AsyncSession, comment_id: str) -> DiscussionComment | None:
    result = await db.execute(select(DiscussionComment).where(DiscussionComment.id == comment_id))
    return result.scalar_one_or_none()


async def create_discussion_comment(
    db: AsyncSession,
    user: User,
    post: DiscussionPost,
    text: str,
    parent_id: str | None = None,
) -> DiscussionComment:
    if parent_id:
        parent = await get_discussion_comment(db, parent_id)
        if not parent or parent.post_id != post.id:
            raise ValueError("Parent comment not found.")

    comment = DiscussionComment(
        post_id=post.id,
        user_id=user.id,
        parent_id=parent_id,
        author_name=user.name,
        text=text.strip(),
    )
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return comment


async def set_post_reaction(
    db: AsyncSession,
    user_id: str,
    post_id: str,
    reaction_type: str,
) -> None:
    result = await db.execute(
        select(DiscussionPostReaction).where(
            DiscussionPostReaction.post_id == post_id,
            DiscussionPostReaction.user_id == user_id,
        )
    )
    existing = result.scalar_one_or_none()
    if existing and existing.reaction_type == reaction_type:
        await db.delete(existing)
    elif existing:
        existing.reaction_type = reaction_type
    else:
        db.add(
            DiscussionPostReaction(
                post_id=post_id,
                user_id=user_id,
                reaction_type=reaction_type,
            )
        )
    await db.commit()


async def set_comment_reaction(
    db: AsyncSession,
    user_id: str,
    comment_id: str,
    reaction_type: str,
) -> None:
    result = await db.execute(
        select(DiscussionCommentReaction).where(
            DiscussionCommentReaction.comment_id == comment_id,
            DiscussionCommentReaction.user_id == user_id,
        )
    )
    existing = result.scalar_one_or_none()
    if existing and existing.reaction_type == reaction_type:
        await db.delete(existing)
    elif existing:
        existing.reaction_type = reaction_type
    else:
        db.add(
            DiscussionCommentReaction(
                comment_id=comment_id,
                user_id=user_id,
                reaction_type=reaction_type,
            )
        )
    await db.commit()
