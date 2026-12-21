"""Load data/catalog.json (the 84 legacy products) into the database.

* Also builds the photos listed in data/product_photos.json (products added in the admin dashboard,
  whose uploads a temporary host disk would lose), as media/products/<sku>.webp.
* Also creates the departments, sub-categories and sizes, including the empty Accessories
  section (Jewellery, Bags) and the "One size" option, when they are missing.

* Idempotent: products are matched by SKU (the legacy ID, e.g. "men-016"). Existing
  products are NOT overwritten, so later edits made in the admin dashboard are safe.
* Images from ../assets are converted to optimised WebP files under media/products/.
* Stock: the legacy site had no stock data. Every size gets --stock units (default 10)
  so the shop is usable; set real quantities in the admin dashboard.

Usage:  python scripts/seed_catalog.py [--stock 10]
        python scripts/seed_catalog.py --images-only   (photos only, no database)
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PIL import Image, ImageOps
from sqlalchemy import select

import app.models  # noqa: F401
from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.catalog import Category, Product, ProductImage, ProductVariant, Size

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
CATALOG = BACKEND / "data" / "catalog.json"
KEPT_PHOTOS = BACKEND / "data" / "product_photos.json"  # photos of products added in the admin

DEPARTMENTS = [("women", "Women", 1), ("men", "Men", 2), ("kids", "Kids", 3), ("accessories", "Accessories", 4)]
SUBCATEGORY_ORDER = [
    "women-basic-tops", "women-dresses", "women-african-prints",
    "men-suits", "men-trousers", "men-two-piece",
    "kids-girls", "kids-boys",
    "accessories-jewellery", "accessories-bags",
]
# Sections the owner asked for (21 Dec 2026) that have no products yet; products are added in the
# admin dashboard. slug, name, department.
EXTRA_SUBCATEGORIES = [("accessories-jewellery", "Jewellery", "accessories"), ("accessories-bags", "Bags", "accessories")]
SIZES = [("XS", "XS", 0), ("S", "S", 1), ("M", "M", 2), ("L", "L", 3), ("XL", "XL", 4), ("XXL", "XXL", 5)]
KIDS_SIZES = [("2-3Y", "2–3Y", 10), ("4-5Y", "4–5Y", 11), ("6-7Y", "6–7Y", 12), ("8-9Y", "8–9Y", 13),
              ("10-12Y", "10–12Y", 14)]  # code (used in SKUs), label shown to shoppers, order
ONE_SIZE = ("ONE", "One size", 20)  # for jewellery, bags and other items without sizes


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def convert_image(src: Path, dest_dir: Path, stem: str) -> str:
    """Write <stem>.webp (max 1200px) and <stem>-thumb.webp (max 480px). Returns the main URL path."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        for suffix, max_px, quality in (("", 1200, 82), ("-thumb", 480, 78)):
            copy = im.copy()
            copy.thumbnail((max_px, max_px * 2))
            copy.save(dest_dir / f"{stem}{suffix}.webp", "WEBP", quality=quality, method=6)
    return f"/media/products/{stem}.webp"


def build_kept_photos(media_dir: Path) -> int:
    """Rebuild the photos of admin-added products from assets/ (see data/product_photos.json)."""
    if not KEPT_PHOTOS.exists():
        return 0
    photos = json.loads(KEPT_PHOTOS.read_text(encoding="utf-8"))["photos"]
    for photo in photos:
        convert_image(ROOT / photo["image"], media_dir, photo["sku"])
    return len(photos)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--stock", type=int, default=10, help="units per size for newly created products")
    parser.add_argument("--images-only", action="store_true",
                        help="only (re)build the product photos in the media folder; don't touch the database")
    args = parser.parse_args()

    data = json.loads(CATALOG.read_text(encoding="utf-8"))["products"]
    media_dir = BACKEND / get_settings().media_dir / "products"
    created = skipped = 0

    if args.images_only:
        # Used by hosting builds: the database already holds the products, but a fresh server
        # has no generated photos (media/ is not in Git).
        for p in data:
            convert_image(ROOT / p["image"], media_dir, p["sku"])
        kept = build_kept_photos(media_dir)
        print(f"Built photos for {len(data)} catalogue products and {kept} admin-added products in {media_dir}")
        return 0

    with SessionLocal() as db:
        sizes = {}
        for code, label, order, group in [(*s, "adult") for s in SIZES] + [(*s, "kids") for s in KIDS_SIZES] + [(*ONE_SIZE, "onesize")]:
            size = db.scalar(select(Size).where(Size.code == code))
            if size is None:
                size = Size(code=code, label=label, sort_order=order, group=group)
                db.add(size)
            sizes[code] = size
        db.flush()

        cats: dict[str, Category] = {}
        for slug, name, order in DEPARTMENTS:
            cat = db.scalar(select(Category).where(Category.slug == slug))
            if cat is None:
                cat = Category(slug=slug, name=name, sort_order=order)
                db.add(cat)
            cats[slug] = cat
        db.flush()
        subcategories = [(p["category_slug"], p["category_name"], p["department"]) for p in data] + EXTRA_SUBCATEGORIES
        for slug, name, department in subcategories:
            if slug in cats:
                continue
            cat = db.scalar(select(Category).where(Category.slug == slug))
            if cat is None:
                cat = Category(
                    slug=slug,
                    name=name,
                    parent_id=cats[department].id,
                    sort_order=SUBCATEGORY_ORDER.index(slug),
                )
                db.add(cat)
                db.flush()
            cats[slug] = cat

        for p in data:
            if db.scalar(select(Product.id).where(Product.sku == p["sku"])):
                skipped += 1
                continue
            src = ROOT / p["image"]
            url = convert_image(src, media_dir, p["sku"])
            product = Product(
                sku=p["sku"],
                slug=f"{slugify(p['name'])}-{p['sku']}",
                name=p["name"],
                description="",
                category_id=cats[p["category_slug"]].id,
                price_pesewas=round(p["price_ghs"] * 100),
                status="active",
            )
            product.images.append(ProductImage(url=url, alt=p["name"], sort_order=0))
            for code in p["sizes"]:
                product.variants.append(
                    ProductVariant(size_id=sizes[code].id, sku=f"{p['sku']}-{code}", stock=args.stock)
                )
            db.add(product)
            created += 1
        db.commit()

    build_kept_photos(media_dir)
    print(f"Catalogue seeded: {created} created, {skipped} already present.")
    if created:
        print(f"NOTE: stock was set to {args.stock} per size — update real quantities in the admin dashboard.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
