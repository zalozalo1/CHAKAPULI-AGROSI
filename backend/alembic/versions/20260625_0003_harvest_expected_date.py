"""harvest expected harvest date

Revision ID: 20260625_0003
Revises: 20260625_0002
Create Date: 2026-06-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260625_0003"
down_revision: Union[str, None] = "20260625_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(col["name"] == column for col in inspector.get_columns(table))


def upgrade() -> None:
    if not _has_column("harvests", "expected_harvest_date"):
        op.add_column("harvests", sa.Column("expected_harvest_date", sa.Date(), nullable=True))


def downgrade() -> None:
    if _has_column("harvests", "expected_harvest_date"):
        op.drop_column("harvests", "expected_harvest_date")
