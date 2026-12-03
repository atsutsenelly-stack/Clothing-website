"""Admin API: access control, audit trail, catalogue/stock management, uploads, orders, moderation."""
import csv
import io
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy import select

from app.core.config import get_settings
from app.models.catalog import ProductVariant
from app.models.commerce import Coupon, Order, OrderItem, OrderStatusHistory
from app.models.content import AuditLog, NewsletterSubscriber, Review
from app.services import email as mail
from tests import factories as f
from tests.conftest import PASSWORD, login, make_user


def png_bytes(size=(600, 800), mode="RGB") -> bytes:
    buf = io.BytesIO()
    Image.new(mode, size, (180, 83, 42) if mode == "RGB" else (180, 83, 42, 128)).save(buf, "PNG")
    return buf.getvalue()


def make_order(db, user, product, qty=1, status="paid", number="NS261203-000001", committed=True):
    v = product.variants[0]
    if committed:
        v.stock -= qty
    o = Order(number=number, user_id=user.id, status=status, payment_status="paid" if status != "pending_payment" else "unpaid",
              subtotal_pesewas=product.price_pesewas * qty, total_pesewas=product.price_pesewas * qty, email=user.email,
              ship_full_name="Ama Mensah", ship_phone="0240000000", ship_line1="1 Road", ship_city="Accra",
              ship_region="Greater Accra", stock_committed=committed)
    o.items.append(OrderItem(product_id=product.id, variant_id=v.id, product_name=product.name, product_sku=product.sku,
                             size_label=v.size.label, unit_price_pesewas=product.price_pesewas, quantity=qty,
                             line_total_pesewas=product.price_pesewas * qty))
    o.history.append(OrderStatusHistory(status=status))
    db.add(o)
    db.commit()
    return o


def actions(db):
    db.expire_all()
    return [a.action for a in db.scalars(select(AuditLog).order_by(AuditLog.id)) if not a.action.startswith("user.login")]


# ---------------- access control ----------------

@pytest.mark.parametrize("path", ["/api/v1/admin/stats", "/api/v1/admin/products", "/api/v1/admin/orders",
                                  "/api/v1/admin/customers", "/api/v1/admin/audit", "/api/v1/admin/newsletter/export"])
def test_admin_routes_require_admin(client, customer, path):
    assert client.get(path).status_code == 401
    login(client)
    assert client.get(path).status_code == 403


def test_admin_writes_need_csrf(admin_client, db):
    cat = f.category(db)
    db.commit()
    r = admin_client.post("/api/v1/admin/products", headers={"X-CSRF-Token": "wrong"},
                          json={"sku": "x-1", "name": "Thing", "category_id": cat.id, "price_pesewas": 1000})
    assert r.status_code == 403


# ---------------- dashboard ----------------

def test_stats(admin_client, db, customer):
    p = f.product(db, price_ghs=100)
    make_order(db, customer, p, qty=2)
    make_order(db, customer, p, status="pending_payment", number="NS261203-000002", committed=False)
    s = admin_client.get("/api/v1/admin/stats?days=7").json()
    assert s["revenue_pesewas"] == 20000 and s["orders"] == 1 and s["average_order_pesewas"] == 20000
    assert s["awaiting_payment"] == 1 and s["to_fulfil"] == 1
    assert len(s["series"]) == 7 and s["series"][-1]["revenue_pesewas"] == 20000
    assert s["top_products"][0]["quantity"] == 2
    assert s["total_customers"] == 1


# ---------------- products, variants, images ----------------

def test_product_lifecycle_is_audited(admin_client, db):
    cat = f.category(db)
    sizes = [f.size(db, c, i) for i, c in enumerate(("S", "M"))]
    db.commit()
    r = admin_client.post("/api/v1/admin/products", json={
        "sku": "Women-099", "name": "Kente wrap dress", "category_id": cat.id, "price_pesewas": 32000,
        "size_ids": [s.id for s in sizes], "initial_stock": 4, "status": "active"})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["sku"] == "women-099" and p["slug"] == "kente-wrap-dress-women-099" and p["stock"] == 8
    assert admin_client.post("/api/v1/admin/products", json={
        "sku": "women-099", "name": "Dup", "category_id": cat.id, "price_pesewas": 1000}).status_code == 409

    bad = admin_client.patch(f"/api/v1/admin/products/{p['id']}", json={"compare_at_pesewas": 30000})
    assert bad.status_code == 422
    r = admin_client.patch(f"/api/v1/admin/products/{p['id']}", json={"price_pesewas": 30000, "compare_at_pesewas": 32000})
    assert r.json()["price_pesewas"] == 30000

    v = p["variants"][0]
    r = admin_client.patch(f"/api/v1/admin/variants/{v['id']}", json={"stock": 1})
    assert r.json()["stock"] == 1
    assert admin_client.patch(f"/api/v1/admin/variants/{v['id']}", json={"stock": -1}).status_code == 422

    r = admin_client.delete(f"/api/v1/admin/products/{p['id']}")
    assert r.json()["status"] == "archived"
    assert admin_client.get("/api/v1/products/kente-wrap-dress-women-099").status_code == 404  # hidden from shop
    assert actions(db) == ["product.created", "product.updated", "stock.adjusted", "product.archived"]
    log = db.scalar(select(AuditLog).where(AuditLog.action == "stock.adjusted"))
    assert log.changes == {"stock": [4, 1]} and log.actor_id is not None


def test_product_list_filters(admin_client, db):
    f.product(db, "women-001", "Red dress", stock=0)
    f.product(db, "women-002", "Blue dress", stock=10)
    assert [p["sku"] for p in admin_client.get("/api/v1/admin/products?stock=out").json()["items"]] == ["women-001"]
    assert [p["sku"] for p in admin_client.get("/api/v1/admin/products?q=blue").json()["items"]] == ["women-002"]
    assert admin_client.get("/api/v1/admin/products?q=%25").json()["total"] == 0  # wildcard escaped


def test_image_upload_is_validated_and_reencoded(admin_client, db):
    p = f.product(db)
    url = f"/api/v1/admin/products/{p.id}/images"
    r = admin_client.post(url, files={"file": ("photo.png", png_bytes(), "image/png")}, data={"alt": "Front view"})
    assert r.status_code == 201, r.text
    img = r.json()["images"][-1]
    assert img["url"].endswith(".webp") and img["alt"] == "Front view"
    media = Path(get_settings().media_dir)
    stored = media / "products" / img["url"].rsplit("/", 1)[1]
    assert stored.exists() and stored.with_name(stored.stem + "-thumb.webp").exists()
    with Image.open(stored) as im:
        assert im.format == "WEBP"

    # Transparent PNGs are flattened; disguised or tiny files are rejected.
    assert admin_client.post(url, files={"file": ("a.png", png_bytes(mode="RGBA"), "image/png")}).status_code == 201
    fake = b"<?php system($_GET['c']); ?>" + b"\0" * 1000
    assert admin_client.post(url, files={"file": ("x.jpg", fake, "image/jpeg")}).status_code == 400
    assert admin_client.post(url, files={"file": ("s.png", png_bytes((50, 50)), "image/png")}).status_code == 400
    gif = io.BytesIO()
    Image.new("RGB", (300, 300)).save(gif, "GIF")
    assert admin_client.post(url, files={"file": ("g.gif", gif.getvalue(), "image/gif")}).status_code == 400

    r = admin_client.delete(f"{url}/{img['id']}")
    assert r.status_code == 200 and not stored.exists()


def test_categories_sizes_colours(admin_client, db):
    dept = admin_client.post("/api/v1/admin/categories", json={"name": "Accessories"}).json()
    child = admin_client.post("/api/v1/admin/categories", json={"name": "Bags", "parent_id": dept["id"]}).json()
    assert child["slug"] == "bags"
    assert admin_client.post("/api/v1/admin/categories", json={"name": "Deep", "parent_id": child["id"]}).status_code == 400
    assert admin_client.delete(f"/api/v1/admin/categories/{dept['id']}").status_code == 409
    assert admin_client.delete(f"/api/v1/admin/categories/{child['id']}").status_code == 204

    s = admin_client.post("/api/v1/admin/sizes", json={"code": "2-3Y", "label": "2–3 years", "group": "kids"}).json()
    assert admin_client.post("/api/v1/admin/sizes", json={"code": "2-3Y", "label": "x"}).status_code == 409
    c = admin_client.post("/api/v1/admin/colours", json={"name": "Terracotta", "hex": "#B4532A"}).json()
    p = f.product(db, sizes=("M",))
    r = admin_client.post(f"/api/v1/admin/products/{p.id}/variants", json={"size_id": s["id"], "colour_id": c["id"], "stock": 2})
    assert r.status_code == 201 and any(v["sku"] == "women-012-2-3Y-terracotta" for v in r.json()["variants"])
    assert admin_client.delete(f"/api/v1/admin/sizes/{s['id']}").status_code == 409
    assert admin_client.delete(f"/api/v1/admin/colours/{c['id']}").status_code == 409


# ---------------- orders ----------------

def test_order_workflow_emails_customer(admin_client, db, customer):
    p = f.product(db, stock=5)
    o = make_order(db, customer, p, qty=2)
    mail.outbox.clear()
    base = f"/api/v1/admin/orders/{o.number}"
    detail = admin_client.get(base).json()
    assert detail["allowed_transitions"] == ["cancelled", "processing", "refunded"]
    assert admin_client.post(f"{base}/status", json={"status": "delivered"}).status_code == 400

    admin_client.post(f"{base}/status", json={"status": "processing"})
    r = admin_client.post(f"{base}/status", json={"status": "shipped", "tracking_number": "GH123", "note": "Sent with rider"})
    assert r.json()["status"] == "shipped" and r.json()["tracking_number"] == "GH123"
    assert any("GH123" in m.text for m in mail.outbox) and len(mail.outbox) == 2
    assert [h["status"] for h in r.json()["history"]] == ["paid", "processing", "shipped"]

    listing = admin_client.get("/api/v1/admin/orders?status=shipped").json()
    assert listing["total"] == 1 and listing["items"][0]["item_count"] == 2
    assert admin_client.get(f"/api/v1/admin/orders?q={customer.email}").json()["total"] == 1


def test_cancelling_paid_order_restocks(admin_client, db, customer):
    p = f.product(db, stock=5)
    o = make_order(db, customer, p, qty=2)
    vid = p.variants[0].id
    admin_client.post(f"/api/v1/admin/orders/{o.number}/status", json={"status": "cancelled", "notify_customer": False})
    db.expire_all()
    assert db.get(ProductVariant, vid).stock == 5


# ---------------- customers ----------------

def test_customer_access_changes(admin_client, db, admin, customer):
    assert admin_client.patch(f"/api/v1/admin/customers/{admin.id}", json={"is_active": False}).status_code == 400
    r = admin_client.patch(f"/api/v1/admin/customers/{customer.id}", json={"is_active": False})
    assert r.json()["is_active"] is False
    from fastapi.testclient import TestClient

    from app.main import app
    with TestClient(app) as other:
        other.get("/api/v1/auth/csrf")
        res = other.post("/api/v1/auth/login", json={"email": customer.email, "password": PASSWORD},
                         headers={"X-CSRF-Token": other.cookies.get("ns_csrf")})
        assert res.status_code in (401, 403)
    assert "user.access_changed" in actions(db)
    rows = admin_client.get("/api/v1/admin/customers?q=ama@").json()["items"]
    assert [c["email"] for c in rows] == [customer.email]


def test_promoting_to_admin(admin_client, db):
    u = make_user(db, email="staff@example.com")
    assert admin_client.patch(f"/api/v1/admin/customers/{u.id}", json={"role": "admin"}).json()["role"] == "admin"


# ---------------- marketing ----------------

def test_coupons(admin_client, db, customer):
    assert admin_client.post("/api/v1/admin/coupons", json={"code": "x", "kind": "percent", "value": 10}).status_code == 422
    assert admin_client.post("/api/v1/admin/coupons", json={"code": "HALF", "kind": "percent", "value": 95}).status_code == 422
    c = admin_client.post("/api/v1/admin/coupons", json={"code": "akwaaba10", "kind": "percent", "value": 10}).json()
    assert c["code"] == "AKWAABA10"
    assert admin_client.post("/api/v1/admin/coupons", json={"code": "AKWAABA10", "kind": "fixed", "value": 500}).status_code == 409
    # Works at checkout pricing straight away
    p = f.product(db, price_ghs=100)
    q = admin_client.post("/api/v1/cart/quote", json={"items": [{"variant_id": p.variants[0].id, "quantity": 1}], "coupon_code": "akwaaba10"}).json()
    assert q["discount_pesewas"] == 1000
    db.get(Coupon, c["id"]).used_count = 1
    db.commit()
    assert admin_client.delete(f"/api/v1/admin/coupons/{c['id']}").status_code == 409
    assert admin_client.patch(f"/api/v1/admin/coupons/{c['id']}", json={"is_active": False}).json()["is_active"] is False


def test_promotions_only_link_internally(admin_client):
    for link in ["https://evil.example", "//evil.example", "javascript:alert(1)"]:
        r = admin_client.post("/api/v1/admin/promotions", json={"title": "Sale", "link_url": link})
        assert r.status_code == 422, link
    p = admin_client.post("/api/v1/admin/promotions", json={"title": "Kente week", "link_url": "/shop/women", "placement": "home_banner"}).json()
    r = admin_client.post(f"/api/v1/admin/promotions/{p['id']}/images", files={"file": ("b.png", png_bytes((1600, 600)), "image/png")})
    assert r.status_code == 200 and r.json()["image_url"].endswith(".webp")
    assert any(x["title"] == "Kente week" for x in admin_client.get("/api/v1/promotions").json())


def test_review_moderation(admin_client, db, customer):
    p = f.product(db)
    db.add(Review(product_id=p.id, user_id=customer.id, rating=5, title="Lovely", body="Fits perfectly"))
    db.commit()
    pending = admin_client.get("/api/v1/admin/reviews").json()
    assert pending["total"] == 1 and pending["items"][0]["author_email"] == customer.email
    assert admin_client.get("/api/v1/reviews/highlights").json() == []
    rid = pending["items"][0]["id"]
    assert admin_client.patch(f"/api/v1/admin/reviews/{rid}", json={"status": "approved"}).status_code == 204
    assert [r["title"] for r in admin_client.get("/api/v1/reviews/highlights").json()] == ["Lovely"]
    assert "review.moderated" in actions(db)


def test_newsletter_export_guards_against_csv_injection(admin_client, db):
    db.add_all([NewsletterSubscriber(email="ama@example.com", unsubscribe_token_hash="a" * 64),
                NewsletterSubscriber(email="=HYPERLINK(evil)@x.com", unsubscribe_token_hash="b" * 64)])
    db.commit()
    r = admin_client.get("/api/v1/admin/newsletter/export")
    assert r.headers["content-type"].startswith("text/csv")
    rows = list(csv.reader(io.StringIO(r.text)))
    assert {row[0] for row in rows[1:]} == {"ama@example.com", "'=HYPERLINK(evil)@x.com"}
    assert "newsletter.exported" in actions(db)
    audit = admin_client.get("/api/v1/admin/audit?action=newsletter").json()
    assert audit["items"][0]["actor_email"] == "admin@example.com"
