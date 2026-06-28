import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database.database import Base


def uuid_str() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class DiscussionPost(Base):
    __tablename__ = "discussion_posts"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_name: Mapped[str] = mapped_column(String(160), nullable=False)
    region_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_public_id: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship("User", back_populates="discussion_posts")
    comments: Mapped[list["DiscussionComment"]] = relationship(
        "DiscussionComment",
        back_populates="post",
        cascade="all, delete-orphan",
        order_by="DiscussionComment.created_at",
    )
    reactions: Mapped[list["DiscussionPostReaction"]] = relationship(
        "DiscussionPostReaction",
        back_populates="post",
        cascade="all, delete-orphan",
    )


class DiscussionComment(Base):
    __tablename__ = "discussion_comments"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    post_id: Mapped[str] = mapped_column(
        ForeignKey("discussion_posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_id: Mapped[str | None] = mapped_column(
        ForeignKey("discussion_comments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    author_name: Mapped[str] = mapped_column(String(160), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    post: Mapped[DiscussionPost] = relationship("DiscussionPost", back_populates="comments")
    user: Mapped["User"] = relationship("User", back_populates="discussion_comments")
    parent: Mapped["DiscussionComment | None"] = relationship(
        "DiscussionComment",
        remote_side="DiscussionComment.id",
        back_populates="replies",
    )
    replies: Mapped[list["DiscussionComment"]] = relationship(
        "DiscussionComment",
        back_populates="parent",
    )
    reactions: Mapped[list["DiscussionCommentReaction"]] = relationship(
        "DiscussionCommentReaction",
        back_populates="comment",
        cascade="all, delete-orphan",
    )


class DiscussionPostReaction(Base):
    __tablename__ = "discussion_post_reactions"
    __table_args__ = (
        UniqueConstraint("post_id", "user_id", name="uq_discussion_post_reaction_user"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    post_id: Mapped[str] = mapped_column(
        ForeignKey("discussion_posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reaction_type: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    post: Mapped[DiscussionPost] = relationship("DiscussionPost", back_populates="reactions")
    user: Mapped["User"] = relationship("User")


class DiscussionCommentReaction(Base):
    __tablename__ = "discussion_comment_reactions"
    __table_args__ = (
        UniqueConstraint("comment_id", "user_id", name="uq_discussion_comment_reaction_user"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=uuid_str)
    comment_id: Mapped[str] = mapped_column(
        ForeignKey("discussion_comments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reaction_type: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    comment: Mapped[DiscussionComment] = relationship("DiscussionComment", back_populates="reactions")
    user: Mapped["User"] = relationship("User")
