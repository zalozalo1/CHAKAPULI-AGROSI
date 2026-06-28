from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from schemas.account import AccountPublic


class UserPublic(BaseModel):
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

    model_config = {"from_attributes": True}


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    preferred_language: str = Field(default="ka", max_length=8)


class VerifyRegistrationRequest(BaseModel):
    email: EmailStr
    code: str = Field(min_length=4, max_length=8)


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    device_name: str | None = Field(default=None, max_length=120)
    device_platform: str | None = Field(default=None, max_length=40)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(min_length=32)
    device_name: str | None = Field(default=None, max_length=120)
    device_platform: str | None = Field(default=None, max_length=40)


class LogoutRequest(BaseModel):
    refresh_token: str = Field(min_length=32)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(min_length=4, max_length=8)
    password: str = Field(min_length=8, max_length=128)


class AuthTokens(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class AuthResponse(BaseModel):
    user: AccountPublic
    tokens: AuthTokens


class RegisterResponse(BaseModel):
    user_id: str
    email: str
    verification_required: bool = True
    message: str


class MessageResponse(BaseModel):
    message: str
