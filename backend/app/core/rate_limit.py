"""Simple in-process sliding-window rate limiter.

Adequate for a single API instance. When running several instances behind a load
balancer, replace the storage with Redis (same interface) — see docs/SECURITY.md.
"""
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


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
    # Behind a reverse proxy, run uvicorn with --proxy-headers and a trusted --forwarded-allow-ips
    # so request.client.host is the real client address. We never trust X-Forwarded-For directly.
    return request.client.host if request.client else "unknown"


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
