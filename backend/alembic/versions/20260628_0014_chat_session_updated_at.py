"""add updated_at to chat sessions

Revision ID: 20260628_0014
Revises: 20260628_0013
Create Date: 2026-06-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260628_0014"
down_revision: Union[str, None] = "20260628_0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(col["name"] == column for col in inspector.get_columns(table))


def upgrade() -> None:
    if not _has_column("chat_sessions", "updated_at"):
        op.add_column("chat_sessions", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))
        op.execute("UPDATE chat_sessions SET updated_at = created_at WHERE updated_at IS NULL")
        op.alter_column("chat_sessions", "updated_at", nullable=False)


def downgrade() -> None:
    if _has_column("chat_sessions", "updated_at"):
        op.drop_column("chat_sessions", "updated_at")
