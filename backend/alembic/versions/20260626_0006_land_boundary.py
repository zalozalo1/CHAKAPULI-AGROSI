"""land boundary geometry

Revision ID: 20260626_0006
Revises: 20260626_0005
Create Date: 2026-06-26
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260626_0006"
down_revision: Union[str, None] = "20260626_0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table_name: str, column_name: str) -> bool:
    inspector = inspect(op.get_bind())
    return any(column["name"] == column_name for column in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("lands", "boundary"):
        op.add_column("lands", sa.Column("boundary", sa.JSON(), nullable=True))


def downgrade() -> None:
    if _has_column("lands", "boundary"):
        op.drop_column("lands", "boundary")
