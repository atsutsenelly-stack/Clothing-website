from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import DB, CurrentUser
from app.core.config import get_settings
from app.core.middleware import CSRF_COOKIE, REFRESH_COOKIE
from app.core.rate_limit import client_ip, enforce, rate_limit
from app.core.security import (
    burn_password_check,
    hash_password,
    hash_token,
    needs_rehash,
    new_opaque_token,
    verify_password,
)
from app.db.session import aware, utcnow
from app.models.user import (
    ROLE_CUSTOMER,
    TOKEN_RESET_PASSWORD,
    TOKEN_VERIFY_EMAIL,
    Role,
    User,
    UserToken,
)
from app.schemas.auth import (
    AuthOut,
    EmailIn,
    LoginIn,
    MessageOut,
    RefreshIn,
    RegisterIn,
    ResetPasswordIn,
    TokenIn,
    UserOut,
)
from app.services import email as mail
from app.services.audit import audit
from app.services.sessions import (
    InvalidRefreshToken,
    clear_auth_cookies,
    ensure_csrf_cookie,
    is_mobile,
    issue_session,
    revoke_all_for_user,
    revoke_token,
    rotate_refresh_token,
    set_auth_cookies,
)

router = APIRouter(prefix="/auth", tags=["auth"])

GENERIC_LOGIN_ERROR = "Incorrect email or password."


def _create_user_token(db, user: User, purpose: str, ttl: timedelta) -> str:
    raw = new_opaque_token()
    db.add(UserToken(user_id=user.id, purpose=purpose, token_hash=hash_token(raw), expires_at=utcnow() + ttl))
    return raw


def _consume_user_token(db, raw: str, purpose: str) -> User:
    row = db.scalar(
        select(UserToken).where(UserToken.token_hash == hash_token(raw), UserToken.purpose == purpose).with_for_update(of=UserToken)
    )
    if row is None or row.used_at is not None or aware(row.expires_at) <= utcnow():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link is invalid or has expired.")
    row.used_at = utcnow()
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link is invalid or has expired.")
    return user


def _auth_response(request: Request, response: Response, user: User, access: str, refresh: str) -> AuthOut:
    out = AuthOut(user=UserOut.model_validate(user))
    if is_mobile(request):
        out.access_token, out.refresh_token = access, refresh
    else:
        set_auth_cookies(response, access, refresh)
    return out


@router.get("/csrf", response_model=MessageOut)
def csrf(request: Request, response: Response):
    """Issue (or refresh) the CSRF cookie that the web client echoes in X-CSRF-Token."""
    ensure_csrf_cookie(response, request.cookies.get(CSRF_COOKIE))
    return MessageOut(message="ok")


@router.post(
    "/register",
    response_model=AuthOut,
    status_code=201,
    dependencies=[Depends(rate_limit("register", 10, 3600))],
)
def register(data: RegisterIn, request: Request, response: Response, db: DB):
    email = data.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists. Try signing in.")
    role = db.scalar(select(Role).where(Role.name == ROLE_CUSTOMER))
    if role is None:
        role = Role(name=ROLE_CUSTOMER)
        db.add(role)
        db.flush()
    user = User(
        email=email,
        password_hash=hash_password(data.password),
        first_name=data.first_name,
        last_name=data.last_name,
        phone=data.phone,
        role_id=role.id,
        marketing_opt_in=data.marketing_opt_in,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "An account with this email already exists. Try signing in."
        ) from None
    db.refresh(user)
    token = _create_user_token(db, user, TOKEN_VERIFY_EMAIL, timedelta(hours=24))
    access, refresh = issue_session(db, user, request)
    audit(db, "user.register", actor_id=user.id, entity_type="user", entity_id=user.id, request=request)
    db.commit()
    mail.send_verification_email(user.email, user.first_name, token)
    return _auth_response(request, response, user, access, refresh)


@router.post("/login", response_model=AuthOut)
def login(data: LoginIn, request: Request, response: Response, db: DB):
    s = get_settings()
    email = data.email.lower()
    ip = client_ip(request)
    enforce(f"login-ip:{ip}", 20, 300)          # per IP: 20 attempts / 5 min
    enforce(f"login-email:{email}", 10, 900)    # per account: 10 attempts / 15 min (credential stuffing)

    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        burn_password_check(data.password)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, GENERIC_LOGIN_ERROR)

    if user.locked_until and aware(user.locked_until) > utcnow():
        burn_password_check(data.password)
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Too many failed attempts. Please try again later or reset your password."
        )

    if not verify_password(data.password, user.password_hash) or not user.is_active:
        user.failed_login_count += 1
        if user.failed_login_count >= s.login_max_failures:
            user.locked_until = utcnow() + timedelta(minutes=s.login_lockout_minutes)
            user.failed_login_count = 0
            audit(db, "user.locked", actor_id=user.id, entity_type="user", entity_id=user.id, request=request)
        audit(db, "user.login_failed", actor_id=user.id, entity_type="user", entity_id=user.id, request=request)
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, GENERIC_LOGIN_ERROR)

    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(data.password)
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = utcnow()
    access, refresh = issue_session(db, user, request)
    audit(db, "user.login", actor_id=user.id, entity_type="user", entity_id=user.id, request=request,
          changes={"forwarded_for": request.headers.get("x-forwarded-for", "")[:200]} if s.log_forwarded_for else None)
    db.commit()
    return _auth_response(request, response, user, access, refresh)


@router.post("/refresh", response_model=AuthOut, dependencies=[Depends(rate_limit("refresh", 60, 300))])
def refresh(request: Request, response: Response, db: DB, body: RefreshIn | None = None):
    raw = (body.refresh_token if body else None) or request.cookies.get(REFRESH_COOKIE)
    if not raw:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired. Please sign in again.")
    try:
        user, access, new_refresh = rotate_refresh_token(db, raw, request)
    except InvalidRefreshToken:
        clear_auth_cookies(response)
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Session expired. Please sign in again."
        ) from None
    db.commit()
    return _auth_response(request, response, user, access, new_refresh)


@router.post("/logout", response_model=MessageOut)
def logout(request: Request, response: Response, db: DB, body: RefreshIn | None = None):
    raw = (body.refresh_token if body else None) or request.cookies.get(REFRESH_COOKIE)
    if raw:
        revoke_token(db, raw)
        db.commit()
    clear_auth_cookies(response)
    return MessageOut(message="Signed out.")


@router.post("/verify-email", response_model=MessageOut, dependencies=[Depends(rate_limit("verify", 20, 3600))])
def verify_email(data: TokenIn, request: Request, db: DB):
    user = _consume_user_token(db, data.token, TOKEN_VERIFY_EMAIL)
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
    audit(db, "user.email_verified", actor_id=user.id, entity_type="user", entity_id=user.id, request=request)
    db.commit()
    return MessageOut(message="Your email has been confirmed.")


@router.post("/resend-verification", response_model=MessageOut)
def resend_verification(user: CurrentUser, db: DB):
    enforce(f"resend-verify:{user.id}", 3, 3600)
    if user.email_verified:
        return MessageOut(message="Your email is already confirmed.")
    token = _create_user_token(db, user, TOKEN_VERIFY_EMAIL, timedelta(hours=24))
    db.commit()
    mail.send_verification_email(user.email, user.first_name, token)
    return MessageOut(message="We've sent you a new confirmation link.")


FORGOT_MSG = "If an account exists for that email, we've sent a password reset link."


@router.post("/forgot-password", response_model=MessageOut, dependencies=[Depends(rate_limit("forgot", 5, 900))])
def forgot_password(data: EmailIn, request: Request, db: DB):
    email = data.email.lower()
    enforce(f"forgot-email:{email}", 3, 3600)
    user = db.scalar(select(User).where(User.email == email))
    if user and user.is_active:
        token = _create_user_token(db, user, TOKEN_RESET_PASSWORD, timedelta(hours=1))
        audit(db, "user.password_reset_requested", actor_id=user.id, entity_type="user", entity_id=user.id,
              request=request)
        db.commit()
        mail.send_password_reset_email(user.email, user.first_name, token)
    # Same response either way, so the endpoint can't be used to discover accounts.
    return MessageOut(message=FORGOT_MSG)


@router.post("/reset-password", response_model=MessageOut, dependencies=[Depends(rate_limit("reset", 10, 900))])
def reset_password(data: ResetPasswordIn, request: Request, response: Response, db: DB):
    user = _consume_user_token(db, data.token, TOKEN_RESET_PASSWORD)
    user.password_hash = hash_password(data.new_password)
    user.failed_login_count = 0
    user.locked_until = None
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()  # they proved control of the inbox
    revoke_all_for_user(db, user.id)
    audit(db, "user.password_reset", actor_id=user.id, entity_type="user", entity_id=user.id, request=request)
    db.commit()
    clear_auth_cookies(response)
    mail.send_password_changed_email(user.email, user.first_name)
    return MessageOut(message="Your password has been reset. Please sign in.")
