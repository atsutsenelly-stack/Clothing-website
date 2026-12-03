"""HTTP middleware: security headers, request-size limits and CSRF protection."""
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import get_settings
from app.core.security import constant_time_equals

ACCESS_COOKIE = "ns_access"
REFRESH_COOKIE = "ns_refresh"
CSRF_COOKIE = "ns_csrf"
CSRF_HEADER = "x-csrf-token"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
CSRF_EXEMPT_PATHS = {"/api/v1/payments/paystack/webhook"}


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("X-Frame-Options", "DENY")
        h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        if request.url.path.startswith("/api/docs") or request.url.path.startswith("/api/redoc"):
            pass  # Swagger UI needs inline scripts from its CDN
        else:
            h.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; img-src 'self'")
        if get_settings().cookie_secure:
            h.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
        if request.url.path.startswith("/api/") and "cache-control" not in h:
            h["Cache-Control"] = "no-store"
        return response


class BodySizeLimitMiddleware:
    """Reject request bodies larger than the configured limit (uploads get a larger allowance)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        s = get_settings()
        is_upload = scope["path"].endswith("/images")
        limit = s.max_upload_bytes + 64_000 if is_upload else s.max_request_bytes

        headers = dict(scope.get("headers") or [])
        declared = headers.get(b"content-length")
        if declared is not None:
            try:
                if int(declared) > limit:
                    await _too_large(scope, receive, send)
                    return
            except ValueError:
                await JSONResponse({"detail": "Invalid Content-Length"}, status_code=400)(scope, receive, send)
                return

        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise _BodyTooLarge
            return message

        try:
            await self.app(scope, limited_receive, send)
        except _BodyTooLarge:
            await _too_large(scope, receive, send)


class _BodyTooLarge(Exception):
    pass


async def _too_large(scope, receive, send):
    await JSONResponse({"detail": "Request body too large"}, status_code=413)(scope, receive, send)


class CSRFMiddleware(BaseHTTPMiddleware):
    """Double-submit-cookie CSRF protection for cookie-authenticated browser requests.

    Requests authenticated with an Authorization header (mobile app) are not subject
    to CSRF because browsers never attach that header automatically.
    """

    async def dispatch(self, request: Request, call_next):
        if request.method in SAFE_METHODS or request.url.path in CSRF_EXEMPT_PATHS:
            return await call_next(request)
        uses_cookie_auth = (
            ACCESS_COOKIE in request.cookies or REFRESH_COOKIE in request.cookies
        ) and "authorization" not in request.headers
        if uses_cookie_auth:
            origin = request.headers.get("origin")
            if origin and origin.rstrip("/") not in get_settings().cors_origin_list:
                return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
            cookie = request.cookies.get(CSRF_COOKIE, "")
            header = request.headers.get(CSRF_HEADER, "")
            if not cookie or not header or not constant_time_equals(cookie, header):
                return JSONResponse({"detail": "CSRF token missing or invalid"}, status_code=403)
        return await call_next(request)
