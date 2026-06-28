"""add compact chat memory and tool audit metadata

Revision ID: 20260628_0015
Revises: 20260628_0014
Create Date: 2026-06-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260628_0015"
down_revision: Union[str, None] = "20260628_0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(col["name"] == column for col in inspector.get_columns(table))


def upgrade() -> None:
    if not _has_column("chat_sessions", "memory_summary"):
        op.add_column("chat_sessions", sa.Column("memory_summary", sa.Text(), nullable=True))
    if not _has_column("chat_sessions", "structured_memory"):
        op.add_column("chat_sessions", sa.Column("structured_memory", sa.JSON(), nullable=True))
    if not _has_column("chat_sessions", "memory_message_count"):
        op.add_column(
            "chat_sessions",
            sa.Column("memory_message_count", sa.Integer(), nullable=False, server_default="0"),
        )
        op.alter_column("chat_sessions", "memory_message_count", server_default=None)
    if not _has_column("chat_sessions", "memory_updated_at"):
        op.add_column("chat_sessions", sa.Column("memory_updated_at", sa.DateTime(timezone=True), nullable=True))
    if not _has_column("messages", "tool_calls"):
        op.add_column("messages", sa.Column("tool_calls", sa.JSON(), nullable=True))


def downgrade() -> None:
    if _has_column("messages", "tool_calls"):
        op.drop_column("messages", "tool_calls")
    if _has_column("chat_sessions", "memory_updated_at"):
        op.drop_column("chat_sessions", "memory_updated_at")
    if _has_column("chat_sessions", "memory_message_count"):
        op.drop_column("chat_sessions", "memory_message_count")
    if _has_column("chat_sessions", "structured_memory"):
        op.drop_column("chat_sessions", "structured_memory")
    if _has_column("chat_sessions", "memory_summary"):
        op.drop_column("chat_sessions", "memory_summary")
