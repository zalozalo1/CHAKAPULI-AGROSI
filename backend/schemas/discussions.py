from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


ReactionType = Literal["like", "love", "laugh", "care", "wow"]
REACTION_TYPES: set[str] = {"like", "love", "laugh", "care", "wow"}


class ReactionRequest(BaseModel):
    reaction_type: ReactionType


class DiscussionCommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    parent_id: str | None = Field(default=None, max_length=80)


class DiscussionCommentPublic(BaseModel):
    id: str
    author: str
    text: str
    parent_id: str | None = None
    reactions: dict[str, int]
    my_reaction: ReactionType | None = None
    replies: list["DiscussionCommentPublic"] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class DiscussionPostPublic(BaseModel):
    id: str
    author: str
    region: str | None = None
    text: str
    image_url: str | None = None
    reactions: dict[str, int]
    my_reaction: ReactionType | None = None
    comments: list[DiscussionCommentPublic]
    created_at: datetime
    updated_at: datetime


def _reaction_counts(reactions) -> dict[str, int]:
    counts: dict[str, int] = {}
    for reaction in reactions:
        reaction_type = reaction.reaction_type
        if reaction_type in REACTION_TYPES:
            counts[reaction_type] = counts.get(reaction_type, 0) + 1
    return counts


def _my_reaction(reactions, user_id: str) -> str | None:
    for reaction in reactions:
        if reaction.user_id == user_id and reaction.reaction_type in REACTION_TYPES:
            return reaction.reaction_type
    return None


def _author_name(item) -> str:
    user = getattr(item, "user", None)
    return getattr(user, "name", None) or item.author_name


def discussion_comment_public_from_model(comment, replies_by_parent: dict[str | None, list], user_id: str):
    return DiscussionCommentPublic(
        id=comment.id,
        author=_author_name(comment),
        text=comment.text,
        parent_id=comment.parent_id,
        reactions=_reaction_counts(comment.reactions),
        my_reaction=_my_reaction(comment.reactions, user_id),
        replies=[
            discussion_comment_public_from_model(reply, replies_by_parent, user_id)
            for reply in replies_by_parent.get(comment.id, [])
        ],
        created_at=comment.created_at,
        updated_at=comment.updated_at,
    )


def discussion_post_public_from_model(post, user_id: str) -> DiscussionPostPublic:
    replies_by_parent: dict[str | None, list] = {}
    for comment in post.comments:
        replies_by_parent.setdefault(comment.parent_id, []).append(comment)

    for bucket in replies_by_parent.values():
        bucket.sort(key=lambda item: item.created_at)

    return DiscussionPostPublic(
        id=post.id,
        author=_author_name(post),
        region=post.region_name,
        text=post.text,
        image_url=post.image_url,
        reactions=_reaction_counts(post.reactions),
        my_reaction=_my_reaction(post.reactions, user_id),
        comments=[
            discussion_comment_public_from_model(comment, replies_by_parent, user_id)
            for comment in replies_by_parent.get(None, [])
        ],
        created_at=post.created_at,
        updated_at=post.updated_at,
    )
