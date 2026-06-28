"""add title to chat sessions

Revision ID: 20260628_0013
Revises: 20260627_0012
Create Date: 2026-06-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260628_0013"
down_revision: Union[str, None] = "20260627_0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(col["name"] == column for col in inspector.get_columns(table))


def upgrade() -> None:
    if not _has_column("chat_sessions", "title"):
        op.add_column("chat_sessions", sa.Column("title", sa.String(length=120), nullable=True))


def downgrade() -> None:
    if _has_column("chat_sessions", "title"):
        op.drop_column("chat_sessions", "title")
