"""require harvests to belong to land

Revision ID: 20260628_0016
Revises: 20260628_0015
Create Date: 2026-06-28
"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy import inspect


revision: str = "20260628_0016"
down_revision: Union[str, None] = "20260628_0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table: str) -> bool:
    return inspect(op.get_bind()).has_table(table)


def _land_fk_name() -> str | None:
    inspector = inspect(op.get_bind())
    for fk in inspector.get_foreign_keys("harvests"):
        if fk.get("referred_table") == "lands" and fk.get("constrained_columns") == ["land_id"]:
            return fk.get("name")
    return None


def upgrade() -> None:
    if not _has_table("harvests"):
        return

    op.execute("DELETE FROM harvests WHERE land_id IS NULL")

    if op.get_bind().dialect.name != "postgresql":
        return

    fk_name = _land_fk_name()
    if fk_name:
        op.drop_constraint(fk_name, "harvests", type_="foreignkey")

    op.alter_column("harvests", "land_id", nullable=False)
    op.create_foreign_key(
        "fk_harvests_land_id_lands",
        "harvests",
        "lands",
        ["land_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    if not _has_table("harvests") or op.get_bind().dialect.name != "postgresql":
        return

    fk_name = _land_fk_name()
    if fk_name:
        op.drop_constraint(fk_name, "harvests", type_="foreignkey")

    op.alter_column("harvests", "land_id", nullable=True)
    op.create_foreign_key(
        "harvests_land_id_fkey",
        "harvests",
        "lands",
        ["land_id"],
        ["id"],
        ondelete="SET NULL",
    )
