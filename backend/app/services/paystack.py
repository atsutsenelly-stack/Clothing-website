"""Minimal Paystack client (server-side only — the secret key never leaves the backend).

Docs: https://paystack.com/docs/api/transaction/
"""
import hashlib
import hmac
from dataclasses import dataclass
from urllib.parse import quote

import httpx

from app.core.config import get_settings


class PaystackError(Exception):
    pass


@dataclass
class InitResult:
    authorization_url: str
    access_code: str
    reference: str


@dataclass
class VerifyResult:
    status: str          # success | failed | abandoned | ongoing | pending | reversed ...
    reference: str
    amount: int          # minor units (pesewas)
    currency: str
    channel: str | None
    transaction_id: str | None
    gateway_response: str | None
    paid_at: str | None
    raw: dict


# Tests replace this with an httpx.MockTransport.
transport: httpx.BaseTransport | None = None


def _client() -> httpx.Client:
    s = get_settings()
    if not s.paystack_secret_key:
        raise PaystackError("Paystack is not configured.")
    return httpx.Client(
        base_url=s.paystack_base_url,
        headers={"Authorization": f"Bearer {s.paystack_secret_key}", "Content-Type": "application/json"},
        timeout=httpx.Timeout(20.0, connect=10.0),
        transport=transport,
    )


def initialize(*, email: str, amount_pesewas: int, reference: str, callback_url: str, metadata: dict) -> InitResult:
    try:
        with _client() as c:
            r = c.post(
                "/transaction/initialize",
                json={
                    "email": email,
                    "amount": amount_pesewas,
                    "currency": "GHS",
                    "reference": reference,
                    "callback_url": callback_url,
                    "metadata": metadata,
                },
            )
        body = r.json()
    except (httpx.HTTPError, ValueError) as e:
        raise PaystackError("Could not reach Paystack.") from e
    if r.status_code != 200 or not body.get("status"):
        raise PaystackError(str(body.get("message") or "Paystack rejected the request."))
    d = body["data"]
    return InitResult(authorization_url=d["authorization_url"], access_code=d["access_code"], reference=d["reference"])


def verify(reference: str) -> VerifyResult:
    try:
        with _client() as c:
            r = c.get(f"/transaction/verify/{quote(reference, safe='')}")
        body = r.json()
    except (httpx.HTTPError, ValueError) as e:
        raise PaystackError("Could not reach Paystack.") from e
    if r.status_code != 200 or not body.get("status"):
        raise PaystackError(str(body.get("message") or "Verification failed."))
    d = body["data"]
    return VerifyResult(
        status=str(d.get("status")),
        reference=str(d.get("reference")),
        amount=int(d.get("amount") or 0),
        currency=str(d.get("currency") or ""),
        channel=d.get("channel"),
        transaction_id=str(d["id"]) if d.get("id") is not None else None,
        gateway_response=(d.get("gateway_response") or "")[:255] or None,
        paid_at=d.get("paid_at") or d.get("paidAt"),
        raw={k: d.get(k) for k in ("id", "status", "reference", "amount", "currency", "channel", "paid_at",
                                   "gateway_response", "fees")},
    )


def valid_signature(raw_body: bytes, signature: str | None) -> bool:
    """Paystack signs webhook bodies with HMAC-SHA512 using the secret key."""
    secret = get_settings().paystack_secret_key
    if not signature or not secret:
        return False
    expected = hmac.new(secret.encode(), raw_body, hashlib.sha512).hexdigest()
    return hmac.compare_digest(expected, signature)
