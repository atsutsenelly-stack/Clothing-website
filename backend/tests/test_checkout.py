"""Cart, checkout, Paystack verification/webhook and order tests (Paystack is mocked: no real charges)."""
import hashlib
import hmac
import json
from datetime import timedelta

import httpx
import pytest
from sqlalchemy import func, select

from app.core.config import get_settings
from app.db.session import utcnow
from app.models.catalog import ProductVariant
from app.models.commerce import Cart, Coupon, Order, Payment, PaymentEvent
from app.services import email as mail
from app.services import paystack
from tests import factories as f
from tests.conftest import login, make_user

SECRET = "sk_test_dummy_for_unit_tests"
ADDRESS = {"full_name": "Ama Mensah", "phone": "+233 24 000 0000", "line1": "12 Oxford St", "city": "Accra",
           "region": "Greater Accra"}


class FakePaystack:
    """Simulates Paystack's initialize + verify endpoints."""

    def __init__(self):
        self.transactions: dict[str, dict] = {}
        self.init_calls: list[dict] = []
        self.verify_override: dict | None = None

    def handler(self, request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == f"Bearer {SECRET}"
        if request.url.path == "/transaction/initialize":
            body = json.loads(request.content)
            self.init_calls.append(body)
            ref = body["reference"]
            self.transactions[ref] = {"id": len(self.transactions) + 1000, "reference": ref, "amount": body["amount"],
                                      "currency": body["currency"], "status": "abandoned", "channel": None}
            return httpx.Response(200, json={"status": True, "data": {
                "authorization_url": f"https://checkout.paystack.com/{ref}", "access_code": "ac_" + ref, "reference": ref}})
        if request.url.path.startswith("/transaction/verify/"):
            ref = request.url.path.rsplit("/", 1)[1]
            tx = self.transactions.get(ref)
            if tx is None:
                return httpx.Response(400, json={"status": False, "message": "Transaction reference not found"})
            data = {**tx, **(self.verify_override or {})}
            return httpx.Response(200, json={"status": True, "data": data})
        return httpx.Response(404, json={"status": False})

    def pay(self, ref, channel="mobile_money", **extra):
        self.transactions[ref].update(status="success", channel=channel, paid_at="2026-12-03T10:00:00Z", **extra)


@pytest.fixture
def ps(monkeypatch):
    fake = FakePaystack()
    monkeypatch.setattr(paystack, "transport", httpx.MockTransport(fake.handler))
    return fake


@pytest.fixture
def shop(db):
    dress = f.product(db, "women-012", "Elegant dress", 250, stock=3)
    suit = f.product(db, "men-009", "Blue Suit", 140, stock=5, cat=f.category(db, "men-suits", "Suits", "men"))
    return {"dress": dress, "suit": suit, "dress_m": dress.variants[1].id, "suit_m": suit.variants[1].id}


def signed(body: dict) -> tuple[bytes, dict]:
    raw = json.dumps(body).encode()
    sig = hmac.new(SECRET.encode(), raw, hashlib.sha512).hexdigest()
    return raw, {"x-paystack-signature": sig, "content-type": "application/json"}


def checkout(client, **extra):
    return client.post("/api/v1/checkout", json={"address": ADDRESS, **extra})


# ---------------- pricing & cart ----------------

def test_guest_quote_uses_database_prices_and_delivery_fee(client, shop):
    r = client.post("/api/v1/cart/quote", json={"items": [{"variant_id": shop["suit_m"], "quantity": 2}]})
    q = r.json()
    assert q["subtotal_pesewas"] == 28000 and q["delivery_fee_pesewas"] == 2000 and q["total_pesewas"] == 30000
    # Above the GH₵500 free-delivery threshold (set in conftest):
    q = client.post("/api/v1/cart/quote", json={"items": [{"variant_id": shop["dress_m"], "quantity": 3}]}).json()
    assert q["subtotal_pesewas"] == 75000 and q["delivery_fee_pesewas"] == 0


def test_client_supplied_prices_are_ignored(client, shop):
    r = client.post("/api/v1/cart/quote",
                    json={"items": [{"variant_id": shop["suit_m"], "quantity": 1, "price_pesewas": 1}]})
    assert r.json()["subtotal_pesewas"] == 14000


def test_quote_flags_stock_problems(client, shop):
    q = client.post("/api/v1/cart/quote", json={"items": [{"variant_id": shop["dress_m"], "quantity": 4}]}).json()
    assert q["ok"] is False and q["lines"][0]["problem"] == "Only 3 left in this size"
    assert client.post("/api/v1/cart/quote", json={"items": [{"variant_id": 1, "quantity": 99}]}).status_code == 422


def test_account_cart_add_update_remove_and_merge(customer_client, shop):
    c = customer_client
    q = c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 2}).json()
    assert q["lines"][0]["quantity"] == 2
    q = c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1}).json()
    assert q["lines"][0]["quantity"] == 3
    q = c.patch(f"/api/v1/cart/items/{shop['suit_m']}", json={"quantity": 1}).json()
    assert q["subtotal_pesewas"] == 14000
    q = c.post("/api/v1/cart/merge", json={"items": [{"variant_id": shop["dress_m"], "quantity": 1},
                                                      {"variant_id": 999999, "quantity": 1}]}).json()
    assert {line["variant_id"] for line in q["lines"]} == {shop["suit_m"], shop["dress_m"]}
    q = c.delete(f"/api/v1/cart/items/{shop['suit_m']}").json()
    assert len(q["lines"]) == 1
    assert c.post("/api/v1/cart/items", json={"variant_id": 999999, "quantity": 1}).status_code == 404


def test_carts_are_private(client, db, shop):
    make_user(db, "a@example.com")
    make_user(db, "b@example.com")
    login(client, "a@example.com")
    client.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    client.post("/api/v1/auth/logout")
    login(client, "b@example.com")
    assert client.get("/api/v1/cart").json()["lines"] == []


def test_wishlist_add_remove_merge(customer_client, shop):
    c = customer_client
    assert [p["sku"] for p in c.post(f"/api/v1/wishlist/{shop['dress'].id}").json()] == ["women-012"]
    assert len(c.post("/api/v1/wishlist/merge", json=[shop["suit"].id, shop["dress"].id, 424242]).json()) == 2
    assert len(c.delete(f"/api/v1/wishlist/{shop['dress'].id}").json()) == 1


def test_coupons(client, db, shop):
    db.add_all([
        Coupon(code="AKWAABA10", kind="percent", value=10),
        Coupon(code="OLD", kind="fixed", value=500, ends_at=utcnow() - timedelta(days=1)),
        Coupon(code="BIG", kind="fixed", value=5000, min_subtotal_pesewas=100000),
    ])
    db.commit()
    items = [{"variant_id": shop["suit_m"], "quantity": 2}]
    q = client.post("/api/v1/cart/quote", json={"items": items, "coupon_code": "akwaaba10"}).json()
    assert q["discount_pesewas"] == 2800 and q["total_pesewas"] == 28000 - 2800 + 2000
    assert "expired" in client.post("/api/v1/cart/quote", json={"items": items, "coupon_code": "OLD"}).json()["coupon_error"]
    assert "Spend at least" in client.post("/api/v1/cart/quote", json={"items": items, "coupon_code": "BIG"}).json()["coupon_error"]


# ---------------- checkout & payment ----------------

def test_checkout_requires_login_and_verified_email(client, db, shop, ps):
    assert checkout(client).status_code == 401
    make_user(db, "new@example.com", verified=False)
    login(client, "new@example.com")
    client.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    assert checkout(client).status_code == 403
    assert client.get("/api/v1/checkout/summary").json()["email_verification_required"] is True


def test_unverified_customer_can_pay_when_verification_is_switched_off(client, db, shop, ps, monkeypatch):
    # The free-hosting trial: no email can be sent, so REQUIRE_VERIFIED_EMAIL_FOR_CHECKOUT=false.
    monkeypatch.setattr(get_settings(), "require_verified_email_for_checkout", False)
    make_user(db, "new@example.com", verified=False)
    login(client, "new@example.com")
    client.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    assert client.get("/api/v1/checkout/summary").json()["email_verification_required"] is False
    assert checkout(client).status_code == 201


def test_checkout_creates_pending_order_with_server_total(customer_client, db, shop, ps):
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 2})
    r = checkout(c)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["authorization_url"].startswith("https://checkout.paystack.com/")
    assert ps.init_calls[0]["amount"] == 30000 and ps.init_calls[0]["currency"] == "GHS"
    order = db.scalar(select(Order).where(Order.number == body["order_number"]))
    assert order.status == "pending_payment" and order.total_pesewas == 30000
    assert order.items[0].unit_price_pesewas == 14000
    # Nothing is paid or deducted yet:
    assert db.get(ProductVariant, shop["suit_m"]).stock == 5


def test_empty_or_changed_cart_cannot_check_out(customer_client, db, shop, ps):
    c = customer_client
    assert checkout(c).status_code == 400
    c.post("/api/v1/cart/items", json={"variant_id": shop["dress_m"], "quantity": 4})  # only 3 in stock
    assert checkout(c).status_code == 409


def test_redirect_alone_never_marks_paid(customer_client, db, shop, ps):
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    ref = checkout(c).json()["reference"]
    # The customer comes back from Paystack but did not pay:
    r = c.get(f"/api/v1/payments/verify/{ref}").json()
    assert r["payment"] == "abandoned" and r["order_status"] == "pending_payment"


def test_successful_payment_full_flow(customer_client, db, shop, ps):
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 2})
    ref = checkout(c).json()["reference"]
    ps.pay(ref)
    r = c.get(f"/api/v1/payments/verify/{ref}").json()
    assert r["payment"] == "success" and r["order_status"] == "paid"
    db.expire_all()
    assert db.get(ProductVariant, shop["suit_m"]).stock == 3
    order = db.scalar(select(Order).where(Order.number == r["order_number"]))
    assert order.payment_status == "paid" and order.stock_committed
    assert db.scalar(select(Cart).where(Cart.user_id == order.user_id)).items == []
    assert any("Order confirmed" in m.subject for m in mail.outbox)
    # Verifying again is harmless (idempotent): stock is not deducted twice.
    c.get(f"/api/v1/payments/verify/{ref}")
    db.expire_all()
    assert db.get(ProductVariant, shop["suit_m"]).stock == 3
    detail = c.get(f"/api/v1/orders/{order.number}").json()
    assert [h["status"] for h in detail["history"]] == ["pending_payment", "paid"]
    assert c.get("/api/v1/orders").json()["items"][0]["number"] == order.number


@pytest.mark.parametrize("override", [{"amount": 100}, {"currency": "NGN"}, {"reference": "someone-elses-ref"}])
def test_tampered_payment_details_are_rejected(customer_client, db, shop, ps, override):
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    ref = checkout(c).json()["reference"]
    ps.pay(ref)
    ps.verify_override = override
    r = c.get(f"/api/v1/payments/verify/{ref}").json()
    assert r["payment"] == "failed" and r["order_status"] == "pending_payment"
    db.expire_all()
    assert db.get(ProductVariant, shop["suit_m"]).stock == 5


def test_cannot_verify_or_view_someone_elses_order(client, db, shop, ps):
    make_user(db, "a@example.com")
    make_user(db, "b@example.com")
    login(client, "a@example.com")
    client.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    body = checkout(client).json()
    client.post("/api/v1/auth/logout")
    login(client, "b@example.com")
    assert client.get(f"/api/v1/payments/verify/{body['reference']}").status_code == 404
    assert client.get(f"/api/v1/orders/{body['order_number']}").status_code == 404
    assert client.post(f"/api/v1/orders/{body['order_number']}/cancel").status_code == 404


def test_webhook_signature_required(client, shop, ps):
    raw, headers = signed({"event": "charge.success", "data": {"reference": "x"}})
    headers["x-paystack-signature"] = "0" * 128
    assert client.post("/api/v1/payments/paystack/webhook", content=raw, headers=headers).status_code == 401


def test_webhook_marks_paid_and_is_idempotent(customer_client, db, shop, ps):
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    ref = checkout(c).json()["reference"]
    ps.pay(ref)
    tx_id = ps.transactions[ref]["id"]
    raw, headers = signed({"event": "charge.success", "data": {"id": tx_id, "reference": ref, "status": "success",
                                                              "amount": 16000, "currency": "GHS"}})
    for _ in range(3):  # Paystack may deliver the same event more than once
        assert c.post("/api/v1/payments/paystack/webhook", content=raw, headers=headers).status_code == 200
    db.expire_all()
    assert db.scalar(select(func.count(PaymentEvent.id))) == 1
    assert db.get(ProductVariant, shop["suit_m"]).stock == 4
    assert db.scalar(select(Payment).where(Payment.reference == ref)).status == "success"


def test_webhook_body_is_not_trusted_without_verification(customer_client, db, shop, ps):
    """A correctly signed event still has to match what Paystack's verify API says."""
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    ref = checkout(c).json()["reference"]
    raw, headers = signed({"event": "charge.success", "data": {"id": 1, "reference": ref, "status": "success"}})
    c.post("/api/v1/payments/paystack/webhook", content=raw, headers=headers)
    db.expire_all()
    assert db.scalar(select(Order)).payment_status == "unpaid"  # verify API still says "abandoned"


def test_customer_can_cancel_unpaid_order_and_retry_payment(customer_client, db, shop, ps):
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    number = checkout(c).json()["order_number"]
    retry = c.post(f"/api/v1/orders/{number}/pay")
    assert retry.status_code == 200 and len(ps.init_calls) == 2
    assert c.post(f"/api/v1/orders/{number}/cancel").json()["status"] == "cancelled"
    assert c.post(f"/api/v1/orders/{number}/pay").status_code == 400


def test_coupon_usage_counted_only_after_payment(customer_client, db, shop, ps):
    db.add(Coupon(code="ONCE", kind="fixed", value=1000, max_uses=1))
    db.commit()
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    body = checkout(c, coupon_code="ONCE").json()
    assert body["total_pesewas"] == 14000 - 1000 + 2000
    assert db.scalar(select(Coupon)).used_count == 0
    ps.pay(body["reference"])
    c.get(f"/api/v1/payments/verify/{body['reference']}")
    db.expire_all()
    assert db.scalar(select(Coupon)).used_count == 1


def test_paystack_outage_keeps_order_for_retry(customer_client, db, shop, monkeypatch):
    def down(request):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(paystack, "transport", httpx.MockTransport(down))
    c = customer_client
    c.post("/api/v1/cart/items", json={"variant_id": shop["suit_m"], "quantity": 1})
    r = checkout(c)
    assert r.status_code == 502 and "saved" in r.json()["detail"]
    assert db.scalar(select(Order)).status == "pending_payment"


# ---------------- reviews ----------------

def test_reviews_moderated_and_verified_purchase(customer_client, db, shop, ps):
    c = customer_client
    slug = shop["suit"].slug
    r = c.post(f"/api/v1/products/{slug}/reviews", json={"rating": 5, "title": "Sharp", "body": "Fits well"})
    assert r.status_code == 201 and r.json()["verified_purchase"] is False and r.json()["author"] == "Ama M."
    assert c.post(f"/api/v1/products/{slug}/reviews", json={"rating": 4}).status_code == 409
    assert c.get(f"/api/v1/products/{slug}/reviews").json()["count"] == 0  # pending until approved
    assert c.post(f"/api/v1/products/{slug}/reviews", json={"rating": 6}).status_code == 422
