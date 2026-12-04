"""Simple in-process sliding-window rate limiter.

Adequate for a single API instance. When running several instances behind a load
balancer, replace the storage with Redis (same interface) — see docs/SECURITY.md.
"""
import ipaddress
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window_seconds: int) -> bool:
        """Record a hit; return False if the key is over its limit."""
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and q[0] <= now - window_seconds:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = SlidingWindowLimiter()


def client_ip(request: Request) -> str:
    """The visitor's address, as reported by the trusted proxies in front of the API.

    Each proxy appends the address it received the request from to X-Forwarded-For, so with N trusted
    proxies the visitor is the N-th entry from the right. Entries further left were sent by the
    visitor and can be anything, so they are never used. If the header is shorter than expected or
    malformed, the socket peer is used instead.
    """
    peer = request.client.host if request.client else "unknown"
    hops = get_settings().trusted_proxy_hops
    if hops == 0:
        return peer
    chain = [part.strip() for part in request.headers.get("x-forwarded-for", "").split(",") if part.strip()]
    if len(chain) < hops:
        return peer
    candidate = chain[-hops]
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return peer


def enforce(key: str, limit: int, window_seconds: int) -> None:
    if not limiter.hit(key, limit, window_seconds):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please wait a moment and try again.",
            headers={"Retry-After": str(window_seconds)},
        )


def rate_limit(name: str, limit: int, window_seconds: int):
    """FastAPI dependency factory limiting a route per client IP."""

    def _dep(request: Request) -> None:
        enforce(f"{name}:{client_ip(request)}", limit, window_seconds)

    return _dep
