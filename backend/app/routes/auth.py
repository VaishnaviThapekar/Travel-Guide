from datetime import timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from ..auth import create_access_token, decode_access_token, hash_password, verify_password
from ..db import SessionLocal
from ..deps import get_current_user_from_auth_header, require_user, utcnow
from ..models import User
from ..schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    ProfileResponse,
    ProfileUpdate,
    ResetPasswordRequest,
    TokenResponse,
    TravelProfile,
    UserCreate,
)

router = APIRouter()


@router.post("/auth/signup", response_model=TokenResponse)
def signup(payload: UserCreate) -> TokenResponse:
    with SessionLocal() as session:
        existing = session.scalars(select(User).where(User.email == payload.email)).first()
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")
        user_id = f"user_{uuid4().hex[:10]}"
        user = User(id=user_id, email=payload.email, hashed_password=hash_password(payload.password))
        session.add(user)
        session.commit()
        access_token = create_access_token(user_id, expires_delta=timedelta(days=7))
        return TokenResponse(access_token=access_token)


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest) -> TokenResponse:
    with SessionLocal() as session:
        user = session.scalars(select(User).where(User.email == payload.email)).first()
        if not user or not verify_password(payload.password, user.hashed_password):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        access_token = create_access_token(user.id, expires_delta=timedelta(days=7))
        return TokenResponse(access_token=access_token)


@router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest) -> dict[str, str]:
    # In production, deliver this token through a trusted email provider instead of returning it.
    with SessionLocal() as session:
        user = session.scalars(select(User).where(User.email == payload.email)).first()
        if not user:
            return {"status": "ok"}
        nonce = uuid4().hex
        user.reset_nonce = nonce
        user.reset_expires_at = utcnow() + timedelta(minutes=30)
        session.commit()
        reset_token = create_access_token(
            user.id,
            expires_delta=timedelta(minutes=30),
            token_type="password_reset",
            nonce=nonce,
        )
        return {"status": "ok", "reset_token": reset_token}


@router.post("/auth/reset-password")
def reset_password(payload: ResetPasswordRequest) -> dict[str, str]:
    user_id = decode_access_token(payload.token, expected_type="password_reset")
    if not user_id:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    with SessionLocal() as session:
        user = session.get(User, user_id)
        if user is None or not user.reset_nonce or not user.reset_expires_at or user.reset_expires_at < utcnow():
            raise HTTPException(status_code=400, detail="Invalid or expired reset token")
        if decode_access_token(payload.token, expected_type="password_reset", expected_nonce=user.reset_nonce) != user.id:
            raise HTTPException(status_code=400, detail="Invalid or expired reset token")
        user.hashed_password = hash_password(payload.password)
        user.reset_nonce = None
        user.reset_expires_at = None
        session.commit()
    return {"status": "ok"}


@router.get("/profile", response_model=ProfileResponse)
def get_profile(current_user: User | None = Depends(get_current_user_from_auth_header)) -> ProfileResponse:
    user = require_user(current_user)
    return ProfileResponse(email=user.email, profile=TravelProfile(**(user.profile_json or {})))


@router.patch("/profile", response_model=ProfileResponse)
def update_profile(
    payload: ProfileUpdate,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> ProfileResponse:
    user = require_user(current_user)
    with SessionLocal() as session:
        persisted_user = session.get(User, user.id)
        if persisted_user is None:
            raise HTTPException(status_code=401, detail="Authentication required")
        persisted_user.profile_json = payload.profile.model_dump()
        session.commit()
        return ProfileResponse(email=persisted_user.email, profile=payload.profile)
