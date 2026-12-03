"""Apply the store owner's catalogue corrections (3 Dec 2026) to a database that was seeded earlier.

seed_catalog.py never overwrites existing products, so it can't deliver these changes:

* Kids' products get kids' sizes (2-3Y ... 10-12Y) instead of the adult S-XXL they were listed with.
  An old size is deleted (which also drops it from shoppers' bags), unless it appears in an order:
  then it is hidden instead, so order history keeps it.
* kids-017 is renamed from "kids two piecw" to "Kids two piece" (and its web address with it),
  unless the name was already changed in the admin dashboard.

Safe to run more than once. Shows what it would do and changes nothing unless you add --apply.

Usage:  python scripts/apply_owner_corrections.py [--apply] [--stock 10]
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from seed_catalog import KIDS_SIZES, slugify
from sqlalchemy import func, select

import app.models  # noqa: F401
from app.db.session import SessionLocal
from app.models.catalog import Category, Product, ProductVariant, Size
from app.models.commerce import OrderItem
from app.services.audit import audit

NAME_FIXES = {"kids-017": ("kids two piecw", "Kids two piece")}


def kids_category_ids(db) -> set[int]:
    kids = db.scalar(select(Category).where(Category.slug == "kids"))
    if kids is None:
        return set()
    return {kids.id, *db.scalars(select(Category.id).where(Category.parent_id == kids.id))}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="make the changes (default: only report them)")
    parser.add_argument("--stock", type=int, default=10, help="units for each new kids' size")
    args = parser.parse_args()
    changes: list[str] = []

    with SessionLocal() as db:
        sizes = {}
        for code, label, order in KIDS_SIZES:
            size = db.scalar(select(Size).where(Size.code == code))
            if size is None:
                size = Size(code=code, label=label, sort_order=order, group="kids")
                db.add(size)
                changes.append(f"add size {label}")
            sizes[code] = size
        db.flush()
        kids_sizes = {s.id for s in sizes.values()}

        products = db.scalars(
            select(Product).where(Product.category_id.in_(kids_category_ids(db))).order_by(Product.sku)
        ).all()
        for product in products:
            if any(v.size_id in kids_sizes for v in product.variants):
                continue  # already has kids' sizes
            for variant in list(product.variants):
                ordered = db.scalar(select(func.count(OrderItem.id)).where(OrderItem.variant_id == variant.id))
                if ordered:
                    variant.is_active = False
                    changes.append(f"{product.sku}: hide size {variant.size.label} (in {ordered} order(s))")
                else:
                    product.variants.remove(variant)
                    db.delete(variant)
                    changes.append(f"{product.sku}: remove size {variant.size.label}")
            db.flush()
            for code, _label, _order in KIDS_SIZES:
                product.variants.append(
                    ProductVariant(size_id=sizes[code].id, sku=f"{product.sku}-{code}", stock=args.stock)
                )
            changes.append(f"{product.sku}: add kids' sizes ({args.stock} each)")

        for sku, (old, new) in NAME_FIXES.items():
            product = db.scalar(select(Product).where(Product.sku == sku))
            if product is not None and product.name == old:
                product.name = new
                product.slug = f"{slugify(new)}-{sku}"
                for image in product.images:
                    if image.alt == old:
                        image.alt = new
                changes.append(f"{sku}: rename to {new!r} (address /product/{product.slug})")

        if not changes:
            print("Nothing to change: the corrections are already in place.")
            return 0
        print("\n".join(changes))
        if not args.apply:
            db.rollback()
            print("\nDry run: nothing was changed. Run again with --apply to make these changes.")
            return 0
        audit(db, "catalog.owner_corrections", entity_type="catalog",
              changes={"count": len(changes)}, note="scripts/apply_owner_corrections.py")
        db.commit()
        print(f"\nDone: {len(changes)} change(s) saved.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
