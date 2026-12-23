
from fastapi import APIRouter, Depends, HTTPException, Request, status
from backend.limiter import limiter
from backend.security_logging import security_logger
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.dependencies import get_db
from backend.models.user import User
from backend.schemas.user import UserCreate, UserResponse
from backend.schemas.auth import LoginRequest, TokenResponse
from backend.utils.security import (
    hash_password,
    verify_password,
    create_access_token
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse)
@limiter.limit("5/minute")
def register(request: Request, user_data: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(
        (User.email == user_data.email) |
        (User.username == user_data.username)
    ).first()

    if existing:
        raise HTTPException(status_code=409, detail="User already exists")

    user = User(
        username=user_data.username,
        email=user_data.email,
        full_name=user_data.full_name,
        hashed_password=hash_password(user_data.password)
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email or username already exists"
        )

    security_logger.info("registration_success user_id=%s", user.id)

    return user


@router.post("/login", response_model=TokenResponse)
@limiter.limit("5/minute")
def login(request: Request, data: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()

    if not user or not verify_password(data.password, user.hashed_password):
        security_logger.warning("login_failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not user.is_active:
        security_logger.warning("login_blocked_inactive user_id=%s", user.id)
        raise HTTPException(status_code=403, detail="Account is inactive")

    security_logger.info("login_success user_id=%s", user.id)

    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer"
    }
