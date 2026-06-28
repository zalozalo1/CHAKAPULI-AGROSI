from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models.user import User, UserProfile, UserSettings


_UNSET = object()


def normalize_email(email: str) -> str:
    return email.strip().lower()


async def get_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(
        select(User)
        .options(selectinload(User.profile), selectinload(User.settings))
        .where(User.email == normalize_email(email))
    )
    return result.scalar_one_or_none()


async def get_user_by_id(db: AsyncSession, user_id: str) -> User | None:
    result = await db.execute(
        select(User)
        .options(selectinload(User.profile), selectinload(User.settings))
        .where(User.id == user_id)
    )
    return result.scalar_one_or_none()


async def ensure_user_profile_and_settings(db: AsyncSession, user: User) -> User:
    loaded = await get_user_by_id(db, user.id)
    if not loaded:
        raise ValueError("User disappeared while loading account data.")

    user = loaded
    changed = False
    if not user.profile:
        user.profile = UserProfile()
        changed = True
    if not user.settings:
        user.settings = UserSettings()
        changed = True
    if changed:
        await db.commit()
    refreshed = await get_user_by_id(db, user.id)
    if not refreshed:
        raise ValueError("User disappeared while refreshing account data.")
    return refreshed


async def create_user_with_defaults(
    db: AsyncSession,
    *,
    name: str,
    email: str,
    password_hash: str,
    preferred_language: str = "ka",
) -> User:
    user = User(
        name=name.strip(),
        email=normalize_email(email),
        password_hash=password_hash,
        is_guest=False,
        is_verified=False,
    )
    user.profile = UserProfile(preferred_language=preferred_language)
    user.settings = UserSettings(language=preferred_language)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def update_unverified_user(
    db: AsyncSession,
    user: User,
    *,
    name: str,
    password_hash: str,
    preferred_language: str = "ka",
) -> User:
    loaded = await get_user_by_id(db, user.id)
    if not loaded:
        raise ValueError("User disappeared while loading account data.")

    user = loaded
    user.name = name.strip()
    user.password_hash = password_hash
    if user.profile:
        user.profile.preferred_language = preferred_language
    else:
        user.profile = UserProfile(preferred_language=preferred_language)
    if user.settings:
        user.settings.language = preferred_language
    else:
        user.settings = UserSettings(language=preferred_language)
    await db.commit()
    refreshed = await get_user_by_id(db, user.id)
    if not refreshed:
        raise ValueError("User disappeared while refreshing account data.")
    return refreshed


async def mark_user_verified(db: AsyncSession, user: User) -> User:
    user.is_verified = True
    user.is_active = True
    await db.commit()
    await db.refresh(user)
    return user


async def touch_user_login(db: AsyncSession, user: User) -> User:
    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(user)
    return user


async def update_user_password(db: AsyncSession, user: User, password_hash: str) -> User:
    user.password_hash = password_hash
    await db.commit()
    await db.refresh(user)
    return user


async def update_user_profile(
    db: AsyncSession,
    user: User,
    *,
    name: str | None | object = _UNSET,
    phone: str | None | object = _UNSET,
    bio: str | None | object = _UNSET,
    experience_years: int | None | object = _UNSET,
    current_location: str | None | object = _UNSET,
    date_of_birth: date | None | object = _UNSET,
) -> User:
    user = await ensure_user_profile_and_settings(db, user)
    if name is not _UNSET and isinstance(name, str):
        cleaned = name.strip()
        if cleaned:
            user.name = cleaned
    if phone is not _UNSET:
        user.phone = (phone.strip() or None) if isinstance(phone, str) else None
    if bio is not _UNSET:
        user.profile.bio = (bio.strip() or None) if isinstance(bio, str) else None
    if experience_years is not _UNSET:
        user.profile.experience_years = experience_years if isinstance(experience_years, int) else None
    if current_location is not _UNSET:
        user.profile.current_location = (
            (current_location.strip() or None) if isinstance(current_location, str) else None
        )
    if date_of_birth is not _UNSET:
        user.profile.date_of_birth = date_of_birth if isinstance(date_of_birth, date) else None
    await db.commit()
    refreshed = await get_user_by_id(db, user.id)
    if not refreshed:
        raise ValueError("User disappeared while refreshing account data.")
    return refreshed


async def update_user_avatar(db: AsyncSession, user: User, avatar_url: str | None) -> User:
    user = await ensure_user_profile_and_settings(db, user)
    user.avatar_url = avatar_url
    await db.commit()
    refreshed = await get_user_by_id(db, user.id)
    if not refreshed:
        raise ValueError("User disappeared while refreshing account data.")
    return refreshed


async def update_user_settings(
    db: AsyncSession,
    user: User,
    *,
    push_notifications: bool | None = None,
    weather_alerts: bool | None = None,
    news_updates: bool | None = None,
    theme_mode: str | None = None,
    language: str | None = None,
) -> User:
    user = await ensure_user_profile_and_settings(db, user)
    if push_notifications is not None:
        user.settings.push_notifications = push_notifications
    if weather_alerts is not None:
        user.settings.weather_alerts = weather_alerts
    if news_updates is not None:
        user.settings.news_updates = news_updates
    if theme_mode is not None:
        user.settings.theme_mode = theme_mode
    if language is not None:
        user.settings.language = language
        user.profile.preferred_language = language
    await db.commit()
    refreshed = await get_user_by_id(db, user.id)
    if not refreshed:
        raise ValueError("User disappeared while refreshing account data.")
    return refreshed
