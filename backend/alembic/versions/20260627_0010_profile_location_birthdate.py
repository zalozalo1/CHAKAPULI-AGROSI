"""profile current location and date of birth

Revision ID: 20260627_0010
Revises: 20260627_0009
Create Date: 2026-06-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260627_0010"
down_revision: Union[str, None] = "20260627_0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table_name: str, column_name: str) -> bool:
    inspector = inspect(op.get_bind())
    return any(column["name"] == column_name for column in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("user_profiles", "current_location"):
        op.add_column("user_profiles", sa.Column("current_location", sa.String(length=160), nullable=True))
    if not _has_column("user_profiles", "date_of_birth"):
        op.add_column("user_profiles", sa.Column("date_of_birth", sa.Date(), nullable=True))


def downgrade() -> None:
    pass
