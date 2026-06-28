import asyncio
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from config.config import VERIFICATION_CODE_EXPIRE_MINUTES
from core.email import send_password_reset_email, send_verification_email
from core.security import (
    create_access_token,
    generate_refresh_token,
    generate_verification_code,
    hash_password,
    hash_secret,
    refresh_token_expires_at,
    verify_password,
)
from crud.auth import (
    consume_verification_code,
    create_user_session,
    create_verification_code,
    get_active_session_by_refresh_token_hash,
    get_active_verification_code,
    get_session_by_refresh_token_hash,
    increment_verification_attempts,
    revoke_all_user_sessions,
    revoke_user_session,
    rotate_user_session,
)
from crud.users import (
    create_user_with_defaults,
    ensure_user_profile_and_settings,
    get_user_by_id,
    get_user_by_email,
    mark_user_verified,
    touch_user_login,
    update_unverified_user,
    update_user_password,
)
from database.database import get_db
from models.user import User
from schemas.auth import (
    AuthResponse,
    AuthTokens,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    MessageResponse,
    RegisterRequest,
    RegisterResponse,
    RefreshTokenRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    VerifyRegistrationRequest,
)
from schemas.account import account_public_from_user


router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> RegisterResponse:
    email = payload.email.lower()
    existing = await get_user_by_email(db, email)

    if existing and existing.is_verified:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered.")

    password_hash = hash_password(payload.password)
    if existing:
        user = await update_unverified_user(
            db,
            existing,
            name=payload.name,
            password_hash=password_hash,
            preferred_language=payload.preferred_language,
        )
    else:
        user = await create_user_with_defaults(
            db,
            name=payload.name,
            email=email,
            password_hash=password_hash,
            preferred_language=payload.preferred_language,
        )

    await _send_new_registration_code(db, user)
    return RegisterResponse(
        user_id=user.id,
        email=email,
        message="Verification code sent. Check your email.",
    )


@router.post("/verify-registration", response_model=AuthResponse)
async def verify_registration(
    payload: VerifyRegistrationRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    email = payload.email.lower()
    verification = await get_active_verification_code(db, target=email, purpose="register")
    if not verification:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification code is invalid or expired.")

    if verification.code_hash != hash_secret(payload.code):
        await increment_verification_attempts(db, verification)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification code is invalid or expired.")

    user = await get_user_by_email(db, email)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    await consume_verification_code(db, verification)
    user = await mark_user_verified(db, user)
    user = await touch_user_login(db, user)
    user = await ensure_user_profile_and_settings(db, user)
    return await _build_auth_response(db, user=user, request=request)


@router.post("/resend-verification", response_model=MessageResponse)
async def resend_verification(
    payload: ResendVerificationRequest,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    user = await get_user_by_email(db, payload.email)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.is_verified:
        return MessageResponse(message="Account is already verified.")

    await _send_new_registration_code(db, user)
    return MessageResponse(message="Verification code sent.")


@router.post("/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    user = await get_user_by_email(db, payload.email)
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled.")
    if not user.is_verified:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Verify your email before signing in.")

    user = await touch_user_login(db, user)
    user = await get_user_by_id(db, user.id) or user
    user = await ensure_user_profile_and_settings(db, user)
    return await _build_auth_response(
        db,
        user=user,
        request=request,
        device_name=payload.device_name,
        device_platform=payload.device_platform,
    )


@router.post("/refresh", response_model=AuthResponse)
async def refresh(
    payload: RefreshTokenRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    session = await get_active_session_by_refresh_token_hash(db, hash_secret(payload.refresh_token))
    if not session:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token.")

    user = await get_user_by_id(db, session.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive.")

    user = await ensure_user_profile_and_settings(db, user)
    refresh_token = generate_refresh_token()
    await rotate_user_session(
        db,
        session,
        refresh_token_hash=hash_secret(refresh_token),
        expires_at=refresh_token_expires_at(),
        device_name=payload.device_name,
        device_platform=payload.device_platform,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    return _auth_response_for_tokens(user=user, refresh_token=refresh_token)


@router.post("/logout", response_model=MessageResponse)
async def logout(payload: LogoutRequest, db: AsyncSession = Depends(get_db)) -> MessageResponse:
    session = await get_session_by_refresh_token_hash(db, hash_secret(payload.refresh_token))
    if session:
        await revoke_user_session(db, session)
    return MessageResponse(message="Logged out.")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(
    payload: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    user = await get_user_by_email(db, payload.email)
    if user and user.email and user.is_active:
        await _send_new_password_reset_code(db, user)

    return MessageResponse(message="If an account exists, a password reset code has been sent.")


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(
    payload: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    email = payload.email.lower()
    verification = await get_active_verification_code(db, target=email, purpose="password_reset")
    if not verification:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset code is invalid or expired.")

    if verification.code_hash != hash_secret(payload.code):
        await increment_verification_attempts(db, verification)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset code is invalid or expired.")

    user = await get_user_by_email(db, email)
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset code is invalid or expired.")

    await consume_verification_code(db, verification)
    await update_user_password(db, user, hash_password(payload.password))
    await revoke_all_user_sessions(db, user.id)
    return MessageResponse(message="Password has been reset.")


async def _send_new_registration_code(db: AsyncSession, user: User) -> None:
    if not user.email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email is required for registration.")

    code = generate_verification_code()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=VERIFICATION_CODE_EXPIRE_MINUTES)
    await create_verification_code(
        db,
        user_id=user.id,
        target=user.email,
        target_type="email",
        purpose="register",
        code_hash=hash_secret(code),
        expires_at=expires_at,
    )
    await asyncio.to_thread(send_verification_email, to_email=user.email, code=code)


async def _send_new_password_reset_code(db: AsyncSession, user: User) -> None:
    if not user.email:
        return

    code = generate_verification_code()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=VERIFICATION_CODE_EXPIRE_MINUTES)
    await create_verification_code(
        db,
        user_id=user.id,
        target=user.email,
        target_type="email",
        purpose="password_reset",
        code_hash=hash_secret(code),
        expires_at=expires_at,
    )
    await asyncio.to_thread(send_password_reset_email, to_email=user.email, code=code)


async def _build_auth_response(
    db: AsyncSession,
    *,
    user: User,
    request: Request,
    device_name: str | None = None,
    device_platform: str | None = None,
) -> AuthResponse:
    refresh_token = generate_refresh_token()
    await create_user_session(
        db,
        user_id=user.id,
        refresh_token_hash=hash_secret(refresh_token),
        expires_at=refresh_token_expires_at(),
        device_name=device_name,
        device_platform=device_platform,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )

    return _auth_response_for_tokens(user=user, refresh_token=refresh_token)


def _auth_response_for_tokens(*, user: User, refresh_token: str) -> AuthResponse:
    tokens = AuthTokens(
        access_token=create_access_token(user.id, {"email": user.email}),
        refresh_token=refresh_token,
    )
    return AuthResponse(user=account_public_from_user(user), tokens=tokens)
