"""lands harvests plants

Revision ID: 20260625_0002
Revises: 20260625_0001
Create Date: 2026-06-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260625_0002"
down_revision: Union[str, None] = "20260625_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(name: str) -> bool:
    return inspect(op.get_bind()).has_table(name)


def upgrade() -> None:
    if not _has_table("plants"):
        op.create_table(
            "plants",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("name_en", sa.String(length=160), nullable=False),
            sa.Column("name_ka", sa.String(length=160), nullable=False),
            sa.Column("emoji", sa.String(length=16), nullable=False),
            sa.Column("category", sa.String(length=80), nullable=False),
            sa.Column("season_en", sa.String(length=160), nullable=False),
            sa.Column("season_ka", sa.String(length=160), nullable=False),
            sa.Column("difficulty", sa.String(length=16), nullable=False),
            sa.Column("water", sa.String(length=80), nullable=False),
            sa.Column("sunlight", sa.String(length=80), nullable=False),
            sa.Column("description_en", sa.Text(), nullable=False),
            sa.Column("description_ka", sa.Text(), nullable=False),
            sa.Column("color", sa.String(length=16), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )

    if not _has_table("plant_tips"):
        op.create_table(
            "plant_tips",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("plant_id", sa.String(), nullable=False),
            sa.Column("text_en", sa.Text(), nullable=False),
            sa.Column("text_ka", sa.Text(), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(["plant_id"], ["plants.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_plant_tips_plant_id", "plant_tips", ["plant_id"])

    if not _has_table("lands"):
        op.create_table(
            "lands",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("region_id", sa.String(), nullable=True),
            sa.Column("name", sa.String(length=160), nullable=False),
            sa.Column("region_name", sa.String(length=160), nullable=True),
            sa.Column("area_hectares", sa.Float(), nullable=True),
            sa.Column("map_x", sa.Float(), nullable=False),
            sa.Column("map_y", sa.Float(), nullable=False),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["region_id"], ["georgian_regions.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_lands_region_id", "lands", ["region_id"])
        op.create_index("ix_lands_user_id", "lands", ["user_id"])

    if not _has_table("harvests"):
        op.create_table(
            "harvests",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("land_id", sa.String(), nullable=True),
            sa.Column("plant_id", sa.String(), nullable=True),
            sa.Column("crop_name", sa.String(length=160), nullable=False),
            sa.Column("crop_name_ka", sa.String(length=160), nullable=False),
            sa.Column("emoji", sa.String(length=16), nullable=False),
            sa.Column("color", sa.String(length=16), nullable=False),
            sa.Column("area_hectares", sa.Float(), nullable=True),
            sa.Column("planted_date", sa.Date(), nullable=True),
            sa.Column("expected_yield", sa.String(length=160), nullable=True),
            sa.Column("actual_yield", sa.String(length=160), nullable=True),
            sa.Column("status", sa.String(length=24), nullable=False),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["land_id"], ["lands.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["plant_id"], ["plants.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_harvests_land_id", "harvests", ["land_id"])
        op.create_index("ix_harvests_plant_id", "harvests", ["plant_id"])
        op.create_index("ix_harvests_user_id", "harvests", ["user_id"])


def downgrade() -> None:
    if _has_table("harvests"):
        op.drop_index("ix_harvests_user_id", table_name="harvests")
        op.drop_index("ix_harvests_plant_id", table_name="harvests")
        op.drop_index("ix_harvests_land_id", table_name="harvests")
        op.drop_table("harvests")
    if _has_table("lands"):
        op.drop_index("ix_lands_user_id", table_name="lands")
        op.drop_index("ix_lands_region_id", table_name="lands")
        op.drop_table("lands")
    if _has_table("plant_tips"):
        op.drop_index("ix_plant_tips_plant_id", table_name="plant_tips")
        op.drop_table("plant_tips")
    if _has_table("plants"):
        op.drop_table("plants")
