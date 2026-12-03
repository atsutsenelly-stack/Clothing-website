"""Races that only a real database can show: two requests confirming payments at the same moment.

SQLite runs one writer at a time, so these tests run only against PostgreSQL
(set TEST_DATABASE_URL to a disposable Neon branch — see docs/TESTING.md).
"""
import threading

import httpx
import pytest
from sqlalchemy import func, select

from app.api.v1.checkout import verify_and_apply
from app.db.session import SessionLocal, engine
from app.main import app
from app.models.catalog import ProductVariant
from app.models.commerce import Order, Payment
from app.models.content import AuditLog
from app.services import email as mail
from app.services import paystack
from tests import factories as f
from tests.conftest import Client, login, make_user
from tests.test_checkout import ADDRESS, FakePaystack

pytestmark = pytest.mark.skipif(engine.dialect.name != "postgresql", reason="needs PostgreSQL row locking")


class RacingPaystack(FakePaystack):
    """Holds every verify call until `parties` requests are inside it, then releases them together."""

    def __init__(self, parties: int):
        super().__init__()
        self.barrier = threading.Barrier(parties, timeout=30)

    def handler(self, request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/transaction/verify/"):
            self.barrier.wait()
        return super().handler(request)


def run_together(jobs):
    """Run (reference, source) jobs in parallel threads, each with its own database session."""
    errors: list[BaseException] = []

    def work(reference, source):
        try:
            with SessionLocal() as db:
                payment = db.scalar(select(Payment).where(Payment.reference == reference))
                verify_and_apply(db, payment, source)
        except BaseException as e:  # noqa: BLE001 - reported below
            errors.append(e)

    threads = [threading.Thread(target=work, args=job) for job in jobs]
    for t in threads:
        t.start()
    for t in threads:
        t.join(60)
    assert not errors, errors


def place_order(client, variant_id):
    client.post("/api/v1/cart/items", json={"variant_id": variant_id, "quantity": 1})
    r = client.post("/api/v1/checkout", json={"address": ADDRESS})
    assert r.status_code == 201, r.text
    return r.json()["reference"]


def count(db, action):
    return db.scalar(select(func.count(AuditLog.id)).where(AuditLog.action == action))


def test_webhook_and_redirect_at_the_same_moment(customer_client, db, monkeypatch):
    """Paystack's webhook and the shopper's return land together: one payment, one email, no false alarm."""
    product = f.product(db, "women-012", "Elegant dress", 250, stock=3)
    variant_id = product.variants[0].id
    racer = RacingPaystack(parties=2)
    monkeypatch.setattr(paystack, "transport", httpx.MockTransport(racer.handler))
    ref = place_order(customer_client, variant_id)
    racer.pay(ref)
    mail.outbox.clear()

    run_together([(ref, "callback"), (ref, "webhook")])

    db.expire_all()
    assert db.get(ProductVariant, variant_id).stock == 2          # taken once
    assert count(db, "payment.success") == 1
    assert count(db, "payment.duplicate") == 0                    # no false "refund required"
    assert sum("Order confirmed" in m.subject for m in mail.outbox) == 1


def test_two_shoppers_pay_for_the_last_item_together(customer_client, db, monkeypatch):
    """Both payments succeed at Paystack; stock never goes below zero and exactly one order is flagged."""
    product = f.product(db, "women-012", "Elegant dress", 250, stock=1)
    variant_id = product.variants[0].id
    racer = RacingPaystack(parties=2)
    monkeypatch.setattr(paystack, "transport", httpx.MockTransport(racer.handler))
    # Stock is only taken on payment, so two shoppers can each have an unpaid order for the last item.
    make_user(db, email="kofi@example.com")
    with Client(app, base_url="http://testserver") as second_shopper:
        login(second_shopper, "kofi@example.com")
        refs = [place_order(customer_client, variant_id), place_order(second_shopper, variant_id)]
    for ref in refs:
        racer.pay(ref)

    run_together([(refs[0], "callback"), (refs[1], "callback")])

    db.expire_all()
    assert db.get(ProductVariant, variant_id).stock == 0
    orders = db.scalars(select(Order)).all()
    assert [o.payment_status for o in orders] == ["paid", "paid"]
    assert count(db, "order.stock_shortfall") == 1                # the second one needs the owner's attention
