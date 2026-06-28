"""chat message media metadata

Revision ID: 20260626_0007
Revises: 20260626_0006
Create Date: 2026-06-26
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260626_0007"
down_revision: Union[str, None] = "20260626_0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    inspector = inspect(op.get_bind())
    if not inspector.has_table(table):
        return False
    return any(col["name"] == column for col in inspector.get_columns(table))


def upgrade() -> None:
    if not _has_column("messages", "message_type"):
        op.add_column(
            "messages",
            sa.Column("message_type", sa.String(), nullable=False, server_default="text"),
        )
        op.alter_column("messages", "message_type", server_default=None)
    if not _has_column("messages", "image_url"):
        op.add_column("messages", sa.Column("image_url", sa.Text(), nullable=True))
    if not _has_column("messages", "image_public_id"):
        op.add_column("messages", sa.Column("image_public_id", sa.String(), nullable=True))
    if not _has_column("messages", "diagnosis_report"):
        op.add_column("messages", sa.Column("diagnosis_report", sa.JSON(), nullable=True))


def downgrade() -> None:
    if _has_column("messages", "diagnosis_report"):
        op.drop_column("messages", "diagnosis_report")
    if _has_column("messages", "image_public_id"):
        op.drop_column("messages", "image_public_id")
    if _has_column("messages", "image_url"):
        op.drop_column("messages", "image_url")
    if _has_column("messages", "message_type"):
        op.drop_column("messages", "message_type")
