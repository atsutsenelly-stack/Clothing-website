import json
import sys
from pathlib import Path

from sqlalchemy import func, select

from app.models.catalog import Product, ProductVariant
from tests import factories as f

BACKEND = Path(__file__).resolve().parents[1]


def test_seed_imports_all_84_legacy_products_faithfully(db, monkeypatch):
    sys.path.insert(0, str(BACKEND / "scripts"))
    import seed_catalog

    monkeypatch.setattr(sys, "argv", ["seed_catalog.py"])
    assert seed_catalog.main() == 0
    assert db.scalar(select(func.count(Product.id))) == 84
    source = json.loads((BACKEND / "data" / "catalog.json").read_text(encoding="utf-8"))["products"]
    for row in source:
        p = db.scalar(select(Product).where(Product.sku == row["sku"]))
        assert p.name == row["name"] and p.price_pesewas == round(row["price_ghs"] * 100)
    # The two "Gray trousers" listings stay separate products
    gray = db.scalars(select(Product).where(Product.name == "Gray trousers").order_by(Product.sku)).all()
    assert [g.sku for g in gray] == ["men-016", "men-019"] and gray[0].slug != gray[1].slug
    assert db.scalar(select(func.count(ProductVariant.id))) == 84 * 5
    # Owner corrections: kids' items use kids' sizes, and the "kids two piecw" typo is fixed.
    kids = db.scalar(select(Product).where(Product.sku == "kids-017"))
    assert kids.name == "Kids two piece" and kids.slug == "kids-two-piece-kids-017"
    assert [v.size.label for v in sorted(kids.variants, key=lambda v: v.size.sort_order)] == [
        "2–3Y", "4–5Y", "6–7Y", "8–9Y", "10–12Y"]
    adult = db.scalar(select(Product).where(Product.sku == "men-016"))
    assert {v.size.code for v in adult.variants} == {"S", "M", "L", "XL", "XXL"}
    # Running it again changes nothing (idempotent)
    assert seed_catalog.main() == 0
    assert db.scalar(select(func.count(Product.id))) == 84


def test_kept_photos_of_admin_added_products_are_rebuilt(tmp_path):
    """Render's free disk is wiped on restart: these photos are rebuilt from assets/ instead."""
    sys.path.insert(0, str(BACKEND / "scripts"))
    import seed_catalog

    photos = json.loads((BACKEND / "data" / "product_photos.json").read_text(encoding="utf-8"))["photos"]
    assert seed_catalog.build_kept_photos(tmp_path) == len(photos) > 0
    for photo in photos:
        assert (tmp_path / f"{photo['sku']}.webp").stat().st_size > 0
        assert (tmp_path / f"{photo['sku']}-thumb.webp").exists()


def test_owner_corrections_update_an_older_database(db, monkeypatch, capsys):
    """A database seeded before the corrections: kids' items had adult sizes and the typo."""
    sys.path.insert(0, str(BACKEND / "scripts"))
    import apply_owner_corrections

    from app.models.commerce import Order, OrderItem
    from tests.conftest import make_user

    girls = f.category(db, "kids-girls", "Girls", "kids")
    typo = f.product(db, "kids-017", "kids two piecw", 50, sizes=("S", "M"), cat=girls)
    other = f.product(db, "kids-001", "Kid Ankara", 45, sizes=("S", "M"), cat=girls)
    adult = f.product(db, "men-016", "Gray trousers", 70, sizes=("S", "M"))
    ordered = other.variants[0]
    customer = make_user(db)
    order = Order(number="NL261203-000001", user_id=customer.id, status="paid", payment_status="paid",
                  subtotal_pesewas=4500, total_pesewas=4500, email=customer.email, ship_full_name="Ama Mensah",
                  ship_phone="0240000000", ship_line1="1 Road", ship_city="Accra", ship_region="Greater Accra")
    order.items.append(OrderItem(product_id=other.id, variant_id=ordered.id, product_name=other.name,
                                 product_sku=other.sku, size_label="S", unit_price_pesewas=4500, quantity=1,
                                 line_total_pesewas=4500))
    db.add(order)
    db.commit()

    monkeypatch.setattr(sys, "argv", ["apply_owner_corrections.py"])  # dry run first
    assert apply_owner_corrections.main() == 0
    db.expire_all()
    assert db.get(Product, typo.id).name == "kids two piecw"  # nothing changed

    monkeypatch.setattr(sys, "argv", ["apply_owner_corrections.py", "--apply"])
    assert apply_owner_corrections.main() == 0
    db.expire_all()
    typo, other, adult = (db.get(Product, p.id) for p in (typo, other, adult))
    assert typo.name == "Kids two piece" and typo.slug == "kids-two-piece-kids-017"
    assert sorted(v.size.code for v in typo.variants) == sorted(["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-12Y"])
    # The size that was ordered is hidden, not deleted, so the order keeps its item.
    assert db.get(ProductVariant, ordered.id).is_active is False
    assert sorted(v.size.code for v in other.variants if v.is_active) == sorted(
        ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-12Y"])
    assert {v.size.code for v in adult.variants} == {"S", "M"}  # adults untouched

    capsys.readouterr()
    assert apply_owner_corrections.main() == 0  # second run: nothing left to do
    assert "Nothing to change" in capsys.readouterr().out


def test_list_filter_search_sort_paginate(client, db):
    cheap = f.product(db, "women-016", "Beach Dress", 35)
    f.product(db, "women-012", "Elegant dress", 250)
    suits = f.category(db, "men-suits", "Suits", "men")
    f.product(db, "men-009", "Blue Suit", 140, cat=suits)
    f.product(db, "men-099", "Hidden Suit", 140, cat=suits, status="draft")

    r = client.get("/api/v1/products").json()
    assert r["total"] == 3  # draft hidden
    assert client.get("/api/v1/products?category=men").json()["total"] == 1
    assert client.get("/api/v1/products?category=women-dresses").json()["total"] == 2
    assert client.get("/api/v1/products?q=elegant").json()["items"][0]["sku"] == "women-012"
    assert client.get("/api/v1/products?q=%25").json()["total"] == 0  # LIKE wildcards are escaped
    assert client.get("/api/v1/products?max_price=100").json()["items"][0]["id"] == cheap.id
    prices = [i["price_pesewas"] for i in client.get("/api/v1/products?sort=price_desc").json()["items"]]
    assert prices == sorted(prices, reverse=True)
    page = client.get("/api/v1/products?page_size=2&page=2").json()
    assert page["pages"] == 2 and len(page["items"]) == 1
    assert client.get("/api/v1/products?sort=drop table").status_code == 422
    assert client.get("/api/v1/products?page_size=1000").status_code == 422


def test_sql_injection_attempt_is_just_a_search_string(client, db):
    f.product(db)
    r = client.get("/api/v1/products", params={"q": "' OR 1=1; DROP TABLE products; --"})
    assert r.status_code == 200 and r.json()["total"] == 0
    assert client.get("/api/v1/products").json()["total"] == 1


def test_product_detail_variants_and_stock_flags(client, db):
    p = f.product(db, stock=2)
    d = client.get(f"/api/v1/products/{p.slug}").json()
    assert d["price_pesewas"] == 25000
    assert [v["size"] for v in d["variants"]] == ["S", "M", "L"]
    assert all(v["available"] and v["low_stock"] for v in d["variants"])
    assert "stock" not in d["variants"][0]  # exact stock is not exposed
    assert d["image"].startswith("http://localhost:8000/media/products/")
    assert client.get("/api/v1/products/does-not-exist").status_code == 404


def test_size_and_in_stock_filters(client, db):
    f.product(db, "women-001", "Crop top", 40, sizes=("S",))
    f.product(db, "women-002", "Black blouse", 50, sizes=("XL",), stock=0)
    assert client.get("/api/v1/products?size=s").json()["total"] == 1
    assert client.get("/api/v1/products?in_stock=true").json()["total"] == 1


def test_related_and_categories(client, db):
    a = f.product(db, "women-011", "Pattern dress", 200)
    f.product(db, "women-012", "Elegant dress", 250)
    rel = client.get(f"/api/v1/products/{a.slug}/related").json()
    assert [r["sku"] for r in rel] == ["women-012"]
    cats = client.get("/api/v1/categories").json()
    assert cats[0]["slug"] == "women" and cats[0]["children"][0]["slug"] == "women-dresses"


def test_categories_count_active_products_so_empty_sections_can_be_hidden(client, db):
    f.product(db, "women-011", "Pattern dress", 200)
    f.product(db, "women-012", "Elegant dress", 250, status="draft")  # not in the shop: not counted
    f.category(db, "accessories-bags", "Bags", "accessories")
    db.commit()
    cats = {c["slug"]: c for c in client.get("/api/v1/categories").json()}
    assert cats["women"]["product_count"] == 1                    # a department counts its sub-categories
    assert cats["women"]["children"][0]["product_count"] == 1
    assert cats["accessories"]["product_count"] == 0
    assert cats["accessories"]["children"][0]["product_count"] == 0


def test_newsletter_subscribe_and_unsubscribe(client):
    import re

    from app.services import email as mail

    r = client.post("/api/v1/newsletter/subscribe", json={"email": "Esi@Example.com"})
    assert r.status_code == 200
    again = client.post("/api/v1/newsletter/subscribe", json={"email": "esi@example.com"})
    assert again.json() == r.json() and len(mail.outbox) == 1
    token = re.search(r"token=([\w-]+)", mail.outbox[0].text).group(1)
    assert client.post("/api/v1/newsletter/unsubscribe", json={"token": token}).status_code == 200
    assert client.post("/api/v1/newsletter/subscribe", json={"email": "not-an-email"}).status_code == 422
