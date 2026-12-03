import re

from sqlalchemy import select

from app.core.security import verify_password
from app.models.content import AuditLog
from app.models.user import RefreshToken, User
from app.services import email as mail
from tests.conftest import PASSWORD, login, make_user

REG = {"email": "Kofi@Example.com", "password": "Kente-weaver-42", "first_name": "Kofi", "last_name": "Boateng"}


def _token_from_last_email() -> str:
    return re.search(r"token=([\w-]+)", mail.outbox[-1].text).group(1)


def test_register_sets_httponly_cookies_and_hashes_password(client, db):
    r = client.post("/api/v1/auth/register", json=REG)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["user"]["email"] == "kofi@example.com"
    assert body["access_token"] is None  # browsers never see raw tokens
    set_cookie = r.headers.get_list("set-cookie")
    assert any(c.startswith("ns_access=") and "HttpOnly" in c for c in set_cookie)
    assert any(c.startswith("ns_refresh=") and "HttpOnly" in c and "Path=/api/v1/auth" in c for c in set_cookie)
    user = db.scalar(select(User).where(User.email == "kofi@example.com"))
    assert user.password_hash.startswith("$argon2id$")
    assert REG["password"] not in user.password_hash
    assert mail.outbox and "Confirm" in mail.outbox[-1].subject


def test_register_duplicate_email_rejected(client):
    assert client.post("/api/v1/auth/register", json=REG).status_code == 201
    client.cookies.clear()
    r = client.post("/api/v1/auth/register", json={**REG, "email": "kofi@example.com"})
    assert r.status_code == 409


def test_register_rejects_weak_password_without_echoing_it(client):
    r = client.post("/api/v1/auth/register", json={**REG, "password": "short1"})
    assert r.status_code == 422
    assert "short1" not in r.text
    assert r.json()["errors"][0]["field"] == "password"


def test_register_rejects_html_in_name(client):
    r = client.post("/api/v1/auth/register", json={**REG, "first_name": "<script>alert(1)</script>"})
    assert r.status_code == 422


def test_login_logout_and_me(client, customer):
    login(client)
    assert client.get("/api/v1/me").json()["email"] == customer.email
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get("/api/v1/me").status_code == 401


def test_login_wrong_password_and_unknown_email_look_identical(client, customer):
    a = client.post("/api/v1/auth/login", json={"email": customer.email, "password": "Wrong-password-1"})
    b = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "Wrong-password-1"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_account_lockout_after_repeated_failures(client, customer, db):
    for _ in range(8):
        client.post("/api/v1/auth/login", json={"email": customer.email, "password": "Wrong-password-1"})
    r = client.post("/api/v1/auth/login", json={"email": customer.email, "password": PASSWORD})
    assert r.status_code == 429
    assert db.scalar(select(AuditLog).where(AuditLog.action == "user.locked")) is not None


def test_login_rate_limited_per_email(client, customer):
    codes = [
        client.post("/api/v1/auth/login", json={"email": "x@example.com", "password": "Wrong-password-1"}).status_code
        for _ in range(11)
    ]
    assert codes[-1] == 429


def test_mobile_login_returns_tokens_and_bearer_works(client, customer):
    r = client.post(
        "/api/v1/auth/login", json={"email": customer.email, "password": PASSWORD}, headers={"X-Client-Type": "mobile"}
    )
    tokens = r.json()
    assert tokens["access_token"] and tokens["refresh_token"]
    assert "ns_access" not in client.cookies
    me = client.get("/api/v1/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    refreshed = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}, headers={"X-Client-Type": "mobile"}
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["refresh_token"] != tokens["refresh_token"]


def test_refresh_rotation_and_reuse_detection(client, customer, db):
    r = client.post(
        "/api/v1/auth/login", json={"email": customer.email, "password": PASSWORD}, headers={"X-Client-Type": "mobile"}
    )
    first = r.json()["refresh_token"]
    hdr = {"X-Client-Type": "mobile"}
    second = client.post("/api/v1/auth/refresh", json={"refresh_token": first}, headers=hdr).json()["refresh_token"]
    # Re-using the old token = theft signal: it fails AND the newer token is revoked too.
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": first}, headers=hdr).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": second}, headers=hdr).status_code == 401
    assert all(t.revoked_at is not None for t in db.scalars(select(RefreshToken)).all())


def test_cookie_refresh_flow(client, customer):
    login(client)
    old = client.cookies.get("ns_refresh")
    client.cookies.delete("ns_access")
    assert client.post("/api/v1/auth/refresh").status_code == 200
    assert client.cookies.get("ns_refresh") != old
    assert client.get("/api/v1/me").status_code == 200


def test_tampered_or_garbage_access_token_rejected(client, customer):
    assert client.get("/api/v1/me", headers={"Authorization": "Bearer not.a.jwt"}).status_code == 401
    import jwt

    forged = jwt.encode({"sub": str(customer.id), "type": "access", "exp": 9999999999}, "wrong-key-" + "y" * 32, algorithm="HS256")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_email_verification_flow(client, db):
    client.post("/api/v1/auth/register", json=REG)
    assert client.get("/api/v1/me").json()["email_verified"] is False
    token = _token_from_last_email()
    assert client.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 200
    assert client.get("/api/v1/me").json()["email_verified"] is True
    # single use
    assert client.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 400


def test_forgot_password_does_not_reveal_accounts(client, customer):
    a = client.post("/api/v1/auth/forgot-password", json={"email": customer.email})
    b = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    assert a.status_code == b.status_code == 200
    assert a.json() == b.json()
    assert len(mail.outbox) == 1


def test_password_reset_flow_revokes_sessions(client, customer, db):
    login(client)
    client.post("/api/v1/auth/forgot-password", json={"email": customer.email})
    token = _token_from_last_email()
    r = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Brand-new-pass-9"})
    assert r.status_code == 200
    assert client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Another-pass-99"}).status_code == 400
    db.expire_all()
    user = db.get(User, customer.id)
    assert verify_password("Brand-new-pass-9", user.password_hash)
    assert all(t.revoked_at is not None for t in db.scalars(select(RefreshToken)).all())
    login(client, password="Brand-new-pass-9")


def test_change_password_requires_current_password(customer_client):
    r = customer_client.post(
        "/api/v1/me/change-password", json={"current_password": "nope-nope-1", "new_password": "Brand-new-pass-9"}
    )
    assert r.status_code == 400
    r = customer_client.post(
        "/api/v1/me/change-password", json={"current_password": PASSWORD, "new_password": "Brand-new-pass-9"}
    )
    assert r.status_code == 200


def test_csrf_required_for_cookie_authenticated_writes(client, customer):
    login(client)
    token = client.cookies.get("ns_csrf")
    # Bypass the helper that adds the header automatically:
    r = TestClientRaw(client).patch("/api/v1/me", json={"first_name": "Evil"})
    assert r.status_code == 403
    r = client.patch("/api/v1/me", json={"first_name": "Akosua"}, headers={"X-CSRF-Token": token})
    assert r.status_code == 200 and r.json()["first_name"] == "Akosua"


def test_csrf_rejects_foreign_origin(client, customer):
    login(client)
    r = client.patch("/api/v1/me", json={"first_name": "Evil"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_profile_update_and_addresses_are_private(client, db):
    make_user(db, "a@example.com")
    make_user(db, "b@example.com")
    login(client, "a@example.com")
    addr = {
        "full_name": "Ama Mensah", "phone": "+233 24 000 0000", "line1": "12 Oxford St",
        "city": "Accra", "region": "Greater Accra", "digital_address": "GA-123-4567",
    }
    created = client.post("/api/v1/me/addresses", json=addr).json()
    assert created["is_default"] is True
    client.post("/api/v1/auth/logout")
    login(client, "b@example.com")
    # IDOR attempts: another customer's address id
    assert client.patch(f"/api/v1/me/addresses/{created['id']}", json=addr).status_code == 404
    assert client.delete(f"/api/v1/me/addresses/{created['id']}").status_code == 404
    assert client.get("/api/v1/me/addresses").json() == []


def test_security_headers_present(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "content-security-policy" in r.headers


def test_oversized_body_rejected(client):
    r = client.post("/api/v1/auth/login", content=b"{" + b" " * 1_100_000 + b"}",
                    headers={"Content-Type": "application/json"})
    assert r.status_code == 413


def test_cors_only_allows_configured_origin(client):
    ok = client.options("/api/v1/auth/login", headers={"Origin": "http://localhost:3000",
                                                       "Access-Control-Request-Method": "POST"})
    bad = client.options("/api/v1/auth/login", headers={"Origin": "https://evil.example",
                                                        "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "access-control-allow-origin" not in bad.headers


class TestClientRaw:
    __test__ = False
    """Send a request with the client's cookies but WITHOUT the automatic CSRF header."""

    def __init__(self, client):
        self.c = client

    def patch(self, url, **kw):
        from fastapi.testclient import TestClient

        return TestClient.request(self.c, "PATCH", url, **kw)
