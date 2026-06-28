from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models.user import AuthVerificationCode, UserSession


async def create_verification_code(
    db: AsyncSession,
    *,
    user_id: str | None,
    target: str,
    target_type: str,
    purpose: str,
    code_hash: str,
    expires_at: datetime,
    max_attempts: int = 5,
) -> AuthVerificationCode:
    verification = AuthVerificationCode(
        user_id=user_id,
        target=target.strip().lower(),
        target_type=target_type,
        purpose=purpose,
        code_hash=code_hash,
        expires_at=expires_at,
        max_attempts=max_attempts,
    )
    db.add(verification)
    await db.commit()
    await db.refresh(verification)
    return verification


async def get_active_verification_code(
    db: AsyncSession,
    *,
    target: str,
    purpose: str,
) -> AuthVerificationCode | None:
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(AuthVerificationCode)
        .where(
            AuthVerificationCode.target == target.strip().lower(),
            AuthVerificationCode.purpose == purpose,
            AuthVerificationCode.consumed_at.is_(None),
            AuthVerificationCode.expires_at > now,
            AuthVerificationCode.attempts < AuthVerificationCode.max_attempts,
        )
        .order_by(AuthVerificationCode.created_at.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def increment_verification_attempts(db: AsyncSession, verification: AuthVerificationCode) -> None:
    verification.attempts += 1
    await db.commit()


async def consume_verification_code(db: AsyncSession, verification: AuthVerificationCode) -> None:
    verification.consumed_at = datetime.now(timezone.utc)
    await db.commit()


async def create_user_session(
    db: AsyncSession,
    *,
    user_id: str,
    refresh_token_hash: str,
    expires_at: datetime,
    device_name: str | None = None,
    device_platform: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> UserSession:
    session = UserSession(
        user_id=user_id,
        refresh_token_hash=refresh_token_hash,
        expires_at=expires_at,
        device_name=device_name,
        device_platform=device_platform,
        ip_address=ip_address,
        user_agent=user_agent,
        last_used_at=datetime.now(timezone.utc),
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def get_session_by_refresh_token_hash(
    db: AsyncSession,
    refresh_token_hash: str,
) -> UserSession | None:
    result = await db.execute(
        select(UserSession).where(UserSession.refresh_token_hash == refresh_token_hash)
    )
    return result.scalar_one_or_none()


async def get_active_session_by_refresh_token_hash(
    db: AsyncSession,
    refresh_token_hash: str,
) -> UserSession | None:
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(UserSession).where(
            UserSession.refresh_token_hash == refresh_token_hash,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
        )
    )
    return result.scalar_one_or_none()


async def rotate_user_session(
    db: AsyncSession,
    session: UserSession,
    *,
    refresh_token_hash: str,
    expires_at: datetime,
    device_name: str | None = None,
    device_platform: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> UserSession:
    session.refresh_token_hash = refresh_token_hash
    session.expires_at = expires_at
    session.last_used_at = datetime.now(timezone.utc)
    if device_name is not None:
        session.device_name = device_name
    if device_platform is not None:
        session.device_platform = device_platform
    if ip_address is not None:
        session.ip_address = ip_address
    if user_agent is not None:
        session.user_agent = user_agent
    await db.commit()
    await db.refresh(session)
    return session


async def revoke_user_session(db: AsyncSession, session: UserSession) -> None:
    if session.revoked_at is None:
        session.revoked_at = datetime.now(timezone.utc)
        await db.commit()


async def revoke_all_user_sessions(db: AsyncSession, user_id: str) -> None:
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(UserSession).where(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None),
        )
    )
    sessions = result.scalars().all()
    for session in sessions:
        session.revoked_at = now
    if sessions:
        await db.commit()
