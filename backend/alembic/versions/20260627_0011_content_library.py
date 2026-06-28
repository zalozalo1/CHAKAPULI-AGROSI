"""content library tables

Revision ID: 20260627_0011
Revises: 20260627_0010
Create Date: 2026-06-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260627_0011"
down_revision: Union[str, None] = "20260627_0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    return inspect(op.get_bind()).has_table(table_name)


def upgrade() -> None:
    # Repair for local DBs that applied the previous content migration while it shared
    # revision id 20260627_0009 with the discussion migration.
    _ensure_discussion_tables()

    if not _has_table("news_articles"):
        op.create_table(
            "news_articles",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("source", sa.String(length=120), nullable=False),
            sa.Column("title", sa.String(length=500), nullable=False),
            sa.Column("url", sa.Text(), nullable=False),
            sa.Column("summary", sa.Text(), nullable=True),
            sa.Column("content", sa.Text(), nullable=True),
            sa.Column("image_url", sa.Text(), nullable=True),
            sa.Column("published_at", sa.Date(), nullable=True),
            sa.Column("language", sa.String(length=12), nullable=False),
            sa.Column("tags", sa.JSON(), nullable=True),
            sa.Column("content_type", sa.String(length=40), nullable=False),
            sa.Column("raw_data", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("url", name="uq_news_articles_url"),
        )
        op.create_index("ix_news_articles_content_type", "news_articles", ["content_type"])
        op.create_index("ix_news_articles_published_at", "news_articles", ["published_at"])
        op.create_index("ix_news_articles_source", "news_articles", ["source"])

    if not _has_table("products"):
        op.create_table(
            "products",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("source", sa.String(length=120), nullable=False),
            sa.Column("source_product_id", sa.String(length=120), nullable=True),
            sa.Column("name", sa.String(length=500), nullable=False),
            sa.Column("url", sa.Text(), nullable=False),
            sa.Column("category", sa.String(length=160), nullable=True),
            sa.Column("subcategory", sa.String(length=160), nullable=True),
            sa.Column("category_paths", sa.JSON(), nullable=True),
            sa.Column("price_gel", sa.Float(), nullable=True),
            sa.Column("currency", sa.String(length=12), nullable=True),
            sa.Column("availability", sa.String(length=80), nullable=True),
            sa.Column("image_url", sa.Text(), nullable=True),
            sa.Column("active_ingredient", sa.Text(), nullable=True),
            sa.Column("summary", sa.Text(), nullable=True),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("usage_text", sa.Text(), nullable=True),
            sa.Column("target_text", sa.Text(), nullable=True),
            sa.Column("tags", sa.JSON(), nullable=True),
            sa.Column("language", sa.String(length=12), nullable=False),
            sa.Column("content_type", sa.String(length=40), nullable=False),
            sa.Column("raw_data", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("source", "source_product_id", name="uq_products_source_product_id"),
            sa.UniqueConstraint("url", name="uq_products_url"),
        )
        op.create_index("ix_products_category", "products", ["category"])
        op.create_index("ix_products_content_type", "products", ["content_type"])
        op.create_index("ix_products_source", "products", ["source"])
        op.create_index("ix_products_subcategory", "products", ["subcategory"])


def downgrade() -> None:
    if _has_table("products"):
        op.drop_table("products")
    if _has_table("news_articles"):
        op.drop_table("news_articles")


def _ensure_discussion_tables() -> None:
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
