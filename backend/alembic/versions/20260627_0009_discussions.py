"""discussion posts, comments, and reactions

Revision ID: 20260627_0009
Revises: 20260626_0008
Create Date: 2026-06-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260627_0009"
down_revision: Union[str, None] = "20260626_0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    return inspect(op.get_bind()).has_table(table_name)


def upgrade() -> None:
    if not _has_table("discussion_posts"):
        op.create_table(
            "discussion_posts",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("author_name", sa.String(length=160), nullable=False),
            sa.Column("region_name", sa.String(length=160), nullable=True),
            sa.Column("text", sa.Text(), nullable=False, server_default=""),
            sa.Column("image_url", sa.Text(), nullable=True),
            sa.Column("image_public_id", sa.String(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_discussion_posts_user_id", "discussion_posts", ["user_id"])
        op.create_index("ix_discussion_posts_created_at", "discussion_posts", ["created_at"])

    if not _has_table("discussion_comments"):
        op.create_table(
            "discussion_comments",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("post_id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("parent_id", sa.String(), nullable=True),
            sa.Column("author_name", sa.String(length=160), nullable=False),
            sa.Column("text", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.ForeignKeyConstraint(["parent_id"], ["discussion_comments.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["post_id"], ["discussion_posts.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_discussion_comments_parent_id", "discussion_comments", ["parent_id"])
        op.create_index("ix_discussion_comments_post_id", "discussion_comments", ["post_id"])
        op.create_index("ix_discussion_comments_user_id", "discussion_comments", ["user_id"])

    if not _has_table("discussion_post_reactions"):
        op.create_table(
            "discussion_post_reactions",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("post_id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("reaction_type", sa.String(length=16), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.ForeignKeyConstraint(["post_id"], ["discussion_posts.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("post_id", "user_id", name="uq_discussion_post_reaction_user"),
        )
        op.create_index("ix_discussion_post_reactions_post_id", "discussion_post_reactions", ["post_id"])
        op.create_index("ix_discussion_post_reactions_user_id", "discussion_post_reactions", ["user_id"])

    if not _has_table("discussion_comment_reactions"):
        op.create_table(
            "discussion_comment_reactions",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("comment_id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("reaction_type", sa.String(length=16), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.ForeignKeyConstraint(["comment_id"], ["discussion_comments.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("comment_id", "user_id", name="uq_discussion_comment_reaction_user"),
        )
        op.create_index("ix_discussion_comment_reactions_comment_id", "discussion_comment_reactions", ["comment_id"])
        op.create_index("ix_discussion_comment_reactions_user_id", "discussion_comment_reactions", ["user_id"])


def downgrade() -> None:
    for table in (
        "discussion_comment_reactions",
        "discussion_post_reactions",
        "discussion_comments",
        "discussion_posts",
    ):
        if _has_table(table):
            op.drop_table(table)
