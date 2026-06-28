"""harvest year + per-crop-per-year uniqueness

Revision ID: 20260625_0004
Revises: 20260625_0003
Create Date: 2026-06-25
"""
from datetime import datetime, timezone
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260625_0004"
down_revision: Union[str, None] = "20260625_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_UNIQUE_NAME = "uq_harvest_crop_year"


def _has_column(table: str, column: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(col["name"] == column for col in inspector.get_columns(table))


def _has_constraint(table: str, name: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(uc["name"] == name for uc in inspector.get_unique_constraints(table))


def upgrade() -> None:
    if not _has_column("harvests", "year"):
        # Add nullable first so existing rows are accepted, backfill, then enforce NOT NULL.
        op.add_column("harvests", sa.Column("year", sa.Integer(), nullable=True))
        op.execute(
            sa.text("UPDATE harvests SET year = :year WHERE year IS NULL").bindparams(
                year=datetime.now(timezone.utc).year
            )
        )
        op.alter_column("harvests", "year", existing_type=sa.Integer(), nullable=False)
        op.create_index("ix_harvests_year", "harvests", ["year"])

    if not _has_constraint("harvests", _UNIQUE_NAME):
        op.create_unique_constraint(_UNIQUE_NAME, "harvests", ["user_id", "plant_id", "land_id", "year"])


def downgrade() -> None:
    if _has_constraint("harvests", _UNIQUE_NAME):
        op.drop_constraint(_UNIQUE_NAME, "harvests", type_="unique")
    if _has_column("harvests", "year"):
        op.drop_index("ix_harvests_year", table_name="harvests")
        op.drop_column("harvests", "year")
