"""initial core schema

Revision ID: 20260625_0001
Revises:
Create Date: 2026-06-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "20260625_0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(name: str) -> bool:
    return inspect(op.get_bind()).has_table(name)


def upgrade() -> None:
    if not _has_table("users"):
        op.create_table(
            "users",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("email", sa.String(length=320), nullable=True),
            sa.Column("password_hash", sa.String(), nullable=True),
            sa.Column("name", sa.String(length=160), nullable=False),
            sa.Column("phone", sa.String(length=40), nullable=True),
            sa.Column("avatar_url", sa.Text(), nullable=True),
            sa.Column("is_guest", sa.Boolean(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("is_verified", sa.Boolean(), nullable=False),
            sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_users_email", "users", ["email"], unique=True)

    if not _has_table("user_profiles"):
        op.create_table(
            "user_profiles",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("bio", sa.Text(), nullable=True),
            sa.Column("experience_years", sa.Integer(), nullable=True),
            sa.Column("primary_activity", sa.String(length=80), nullable=True),
            sa.Column("preferred_language", sa.String(length=8), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id"),
        )

    if not _has_table("user_settings"):
        op.create_table(
            "user_settings",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("push_notifications", sa.Boolean(), nullable=False),
            sa.Column("weather_alerts", sa.Boolean(), nullable=False),
            sa.Column("news_updates", sa.Boolean(), nullable=False),
            sa.Column("theme_mode", sa.String(length=16), nullable=False),
            sa.Column("language", sa.String(length=8), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id"),
        )

    if not _has_table("auth_verification_codes"):
        op.create_table(
            "auth_verification_codes",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=True),
            sa.Column("target", sa.String(length=320), nullable=False),
            sa.Column("target_type", sa.String(length=16), nullable=False),
            sa.Column("purpose", sa.String(length=32), nullable=False),
            sa.Column("code_hash", sa.String(length=128), nullable=False),
            sa.Column("attempts", sa.Integer(), nullable=False),
            sa.Column("max_attempts", sa.Integer(), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_auth_verification_codes_target", "auth_verification_codes", ["target"])
        op.create_index("ix_auth_verification_codes_user_id", "auth_verification_codes", ["user_id"])

    if not _has_table("user_sessions"):
        op.create_table(
            "user_sessions",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("refresh_token_hash", sa.String(length=128), nullable=False),
            sa.Column("device_name", sa.String(length=120), nullable=True),
            sa.Column("device_platform", sa.String(length=40), nullable=True),
            sa.Column("ip_address", sa.String(length=64), nullable=True),
            sa.Column("user_agent", sa.Text(), nullable=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("refresh_token_hash"),
        )
        op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])

    if not _has_table("georgian_regions"):
        op.create_table(
            "georgian_regions",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("name_en", sa.String(), nullable=False),
            sa.Column("name_ka", sa.String(), nullable=False),
            sa.Column("aliases", sa.Text(), nullable=True),
            sa.Column("climate", sa.Text(), nullable=True),
            sa.Column("soil_types", sa.Text(), nullable=True),
            sa.Column("avg_temp_c", sa.String(), nullable=True),
            sa.Column("annual_rainfall_mm", sa.String(), nullable=True),
            sa.Column("primary_crops", sa.Text(), nullable=True),
            sa.Column("agricultural_notes", sa.Text(), nullable=True),
            sa.Column("common_risks", sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_georgian_regions_name_en", "georgian_regions", ["name_en"], unique=True)

    if not _has_table("chat_sessions"):
        op.create_table(
            "chat_sessions",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("agent_type", sa.String(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_chat_sessions_user_id", "chat_sessions", ["user_id"])

    if not _has_table("messages"):
        op.create_table(
            "messages",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("session_id", sa.String(), nullable=False),
            sa.Column("role", sa.String(), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["session_id"], ["chat_sessions.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_messages_session_id", "messages", ["session_id"])


def downgrade() -> None:
    if _has_table("messages"):
        op.drop_index("ix_messages_session_id", table_name="messages")
        op.drop_table("messages")
    if _has_table("chat_sessions"):
        op.drop_index("ix_chat_sessions_user_id", table_name="chat_sessions")
        op.drop_table("chat_sessions")
    if _has_table("georgian_regions"):
        op.drop_index("ix_georgian_regions_name_en", table_name="georgian_regions")
        op.drop_table("georgian_regions")
    if _has_table("user_sessions"):
        op.drop_index("ix_user_sessions_user_id", table_name="user_sessions")
        op.drop_table("user_sessions")
    if _has_table("auth_verification_codes"):
        op.drop_index("ix_auth_verification_codes_user_id", table_name="auth_verification_codes")
        op.drop_index("ix_auth_verification_codes_target", table_name="auth_verification_codes")
        op.drop_table("auth_verification_codes")
    if _has_table("user_settings"):
        op.drop_table("user_settings")
    if _has_table("user_profiles"):
        op.drop_table("user_profiles")
    if _has_table("users"):
        op.drop_index("ix_users_email", table_name="users")
        op.drop_table("users")
