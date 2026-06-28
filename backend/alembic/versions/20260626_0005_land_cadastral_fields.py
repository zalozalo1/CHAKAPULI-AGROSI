"""land cadastral fields

Revision ID: 20260626_0005
Revises: 20260625_0004
Create Date: 2026-06-26
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260626_0005"
down_revision: Union[str, None] = "20260625_0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table_name: str, column_name: str) -> bool:
    inspector = inspect(op.get_bind())
    return any(column["name"] == column_name for column in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("lands", "cadastral_code"):
        op.add_column("lands", sa.Column("cadastral_code", sa.String(length=80), nullable=True))
        op.create_index("ix_lands_cadastral_code", "lands", ["cadastral_code"])
    if not _has_column("lands", "source"):
        op.add_column("lands", sa.Column("source", sa.String(length=80), nullable=True))
    if not _has_column("lands", "source_id"):
        op.add_column("lands", sa.Column("source_id", sa.String(length=120), nullable=True))
    if not _has_column("lands", "source_url"):
        op.add_column("lands", sa.Column("source_url", sa.Text(), nullable=True))
    if not _has_column("lands", "longitude"):
        op.add_column("lands", sa.Column("longitude", sa.Float(), nullable=True))
    if not _has_column("lands", "latitude"):
        op.add_column("lands", sa.Column("latitude", sa.Float(), nullable=True))


def downgrade() -> None:
    for column_name in ("latitude", "longitude", "source_url", "source_id", "source"):
        if _has_column("lands", column_name):
            op.drop_column("lands", column_name)
    if _has_column("lands", "cadastral_code"):
        op.drop_index("ix_lands_cadastral_code", table_name="lands")
        op.drop_column("lands", "cadastral_code")
