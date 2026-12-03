"""Small helpers to create catalogue rows in tests."""
from sqlalchemy import select

from app.models.catalog import Category, Product, ProductImage, ProductVariant, Size


def size(db, code="M", order=2):
    s = db.scalar(select(Size).where(Size.code == code))
    if s is None:
        s = Size(code=code, label=code, sort_order=order)
        db.add(s)
        db.flush()
    return s


def category(db, slug="women-dresses", name="Dresses", parent_slug="women"):
    parent = db.scalar(select(Category).where(Category.slug == parent_slug))
    if parent is None:
        parent = Category(slug=parent_slug, name=parent_slug.title())
        db.add(parent)
        db.flush()
    cat = db.scalar(select(Category).where(Category.slug == slug))
    if cat is None:
        cat = Category(slug=slug, name=name, parent_id=parent.id)
        db.add(cat)
        db.flush()
    return cat


def product(db, sku="women-012", name="Elegant dress", price_ghs=250, stock=5, sizes=("S", "M", "L"),
            cat=None, status="active", **extra):
    cat = cat or category(db)
    p = Product(sku=sku, slug=f"{name.lower().replace(' ', '-')}-{sku}", name=name, category_id=cat.id,
                price_pesewas=round(price_ghs * 100), status=status, **extra)
    p.images.append(ProductImage(url=f"/media/products/{sku}.webp", alt=name))
    for i, code in enumerate(sizes):
        p.variants.append(ProductVariant(size_id=size(db, code, i).id, sku=f"{sku}-{code}", stock=stock))
    db.add(p)
    db.commit()
    db.refresh(p)
    return p
