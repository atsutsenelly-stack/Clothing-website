"""Login sessions: refresh-token rotation with reuse detection, and cookie handling."""
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Request, Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.middleware import ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE
from app.core.rate_limit import client_ip
from app.core.security import create_access_token, hash_token, new_opaque_token
from app.db.session import aware, utcnow
from app.models.user import RefreshToken, User

REFRESH_COOKIE_PATH = "/api/v1/auth"


class InvalidRefreshToken(Exception):
    pass


def issue_session(db: Session, user: User, request: Request, family_id: str | None = None) -> tuple[str, str]:
    """Create an access token and a new refresh token. Returns (access, refresh)."""
    s = get_settings()
    refresh = new_opaque_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(refresh),
            family_id=family_id or secrets.token_hex(16),
            expires_at=utcnow() + timedelta(days=s.refresh_token_days),
            user_agent=(request.headers.get("user-agent") or "")[:255],
            ip=client_ip(request),
        )
    )
    return create_access_token(user.id, user.role_name), refresh


def rotate_refresh_token(db: Session, raw_token: str, request: Request) -> tuple[User, str, str]:
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_token)).with_for_update(of=RefreshToken))
    if row is None:
        raise InvalidRefreshToken
    if row.revoked_at is not None:
        # A rotated token was presented again: assume theft and end every session in the family.
        revoke_family(db, row.family_id)
        db.commit()
        raise InvalidRefreshToken
    if aware(row.expires_at) <= utcnow():
        raise InvalidRefreshToken
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise InvalidRefreshToken
    access, refresh = issue_session(db, user, request, family_id=row.family_id)
    db.flush()
    new_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(refresh)))
    row.revoked_at = utcnow()
    row.replaced_by_id = new_row.id if new_row else None
    return user, access, refresh


def revoke_token(db: Session, raw_token: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == hash_token(raw_token), RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def revoke_family(db: Session, family_id: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def revoke_all_for_user(db: Session, user_id: int) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def _cookie_kwargs() -> dict:
    s = get_settings()
    return {"secure": s.cookie_secure, "samesite": "lax", "domain": s.cookie_domain}


def set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    s = get_settings()
    kw = _cookie_kwargs()
    response.set_cookie(ACCESS_COOKIE, access, max_age=s.access_token_minutes * 60, httponly=True, path="/", **kw)
    response.set_cookie(
        REFRESH_COOKIE, refresh, max_age=s.refresh_token_days * 86400, httponly=True, path=REFRESH_COOKIE_PATH, **kw
    )
    ensure_csrf_cookie(response, None)


def ensure_csrf_cookie(response: Response, existing: str | None) -> str:
    token = existing or secrets.token_urlsafe(32)
    # Readable by JS on purpose (double-submit pattern); it is not an auth credential.
    response.set_cookie(CSRF_COOKIE, token, max_age=30 * 86400, httponly=False, path="/", **_cookie_kwargs())
    return token


def clear_auth_cookies(response: Response) -> None:
    kw = _cookie_kwargs()
    response.delete_cookie(ACCESS_COOKIE, path="/", **kw)
    response.delete_cookie(REFRESH_COOKIE, path=REFRESH_COOKIE_PATH, **kw)


def is_mobile(request: Request) -> bool:
    return request.headers.get("x-client-type", "").lower() == "mobile"


def now_utc() -> datetime:
    return datetime.now(UTC)
