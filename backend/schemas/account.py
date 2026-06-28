from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from models.user import User


class AccountSettingsPublic(BaseModel):
    push_notifications: bool
    weather_alerts: bool
    news_updates: bool
    theme_mode: Literal["light", "dark"]
    language: Literal["en", "ka"]


class AccountPublic(BaseModel):
    id: str
    email: str | None
    name: str
    phone: str | None = None
    avatar_url: str | None = None
    is_guest: bool
    is_active: bool
    is_verified: bool
    last_login_at: datetime | None = None
    created_at: datetime
    bio: str | None = None
    experience_years: int | None = None
    current_location: str | None = None
    date_of_birth: date | None = None
    settings: AccountSettingsPublic


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=40)
    bio: str | None = Field(default=None, max_length=2000)
    experience_years: int | None = Field(default=None, ge=0, le=100)
    current_location: str | None = Field(default=None, max_length=160)
    date_of_birth: date | None = None


class SettingsUpdateRequest(BaseModel):
    push_notifications: bool | None = None
    weather_alerts: bool | None = None
    news_updates: bool | None = None
    theme_mode: Literal["light", "dark"] | None = None
    language: Literal["en", "ka"] | None = None


def account_public_from_user(user: User) -> AccountPublic:
    settings = user.settings
    profile = user.profile
    return AccountPublic(
        id=user.id,
        email=user.email,
        name=user.name,
        phone=user.phone,
        avatar_url=user.avatar_url,
        is_guest=user.is_guest,
        is_active=user.is_active,
        is_verified=user.is_verified,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
        bio=profile.bio if profile else None,
        experience_years=profile.experience_years if profile else None,
        current_location=profile.current_location if profile else None,
        date_of_birth=profile.date_of_birth if profile else None,
        settings=AccountSettingsPublic(
            push_notifications=settings.push_notifications if settings else True,
            weather_alerts=settings.weather_alerts if settings else True,
            news_updates=settings.news_updates if settings else False,
            theme_mode=settings.theme_mode if settings and settings.theme_mode in {"light", "dark"} else "light",
            language=settings.language if settings and settings.language in {"en", "ka"} else "ka",
        ),
    )
