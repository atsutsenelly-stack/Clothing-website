import math
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select

from app.api.deps import DB
from app.db.session import utcnow
from app.models.catalog import Category, Product
from app.models.content import Promotion
from app.schemas.catalog import (
    CategoryOut,
    PriceRange,
    ProductCard,
    ProductDetail,
    ProductPage,
    ProductQuery,
    PromotionOut,
)
from app.services.catalog import (
    CARD_LOADERS,
    build_product_query,
    rating_stats,
    to_card,
    to_detail,
)

router = APIRouter(tags=["catalog"])


@router.get("/categories", response_model=list[CategoryOut])
def categories(db: DB):
    rows = db.scalars(select(Category).where(Category.is_active.is_(True)).order_by(Category.sort_order)).all()
    by_parent: dict[int | None, list[Category]] = {}
    for c in rows:
        by_parent.setdefault(c.parent_id, []).append(c)
    counts = dict(db.execute(
        select(Product.category_id, func.count(Product.id)).where(Product.status == "active").group_by(Product.category_id)
    ).all())

    def build(c: Category, parent: Category | None) -> CategoryOut:
        children = [build(ch, c) for ch in by_parent.get(c.id, [])]
        return CategoryOut(
            id=c.id, slug=c.slug, name=c.name, parent_slug=parent.slug if parent else None,
            product_count=counts.get(c.id, 0) + sum(ch.product_count for ch in children),
            children=children,
        )

    return [build(c, None) for c in by_parent.get(None, [])]


@router.get("/products", response_model=ProductPage)
def list_products(db: DB, params: Annotated[ProductQuery, Query()]):
    stmt = build_product_query(db, params)
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.scalars(
        stmt.options(*CARD_LOADERS).offset((params.page - 1) * params.page_size).limit(params.page_size)
    ).unique().all()
    stats = rating_stats(db, [p.id for p in rows])
    return ProductPage(
        items=[to_card(p, stats) for p in rows],
        total=total,
        page=params.page,
        page_size=params.page_size,
        pages=max(1, math.ceil(total / params.page_size)),
    )


@router.get("/products/price-range", response_model=PriceRange)
def price_range(db: DB):
    lo, hi = db.execute(
        select(func.min(Product.price_pesewas), func.max(Product.price_pesewas)).where(Product.status == "active")
    ).one()
    return PriceRange(min_pesewas=lo or 0, max_pesewas=hi or 0)


def _active_product(db, slug: str) -> Product:
    p = db.scalar(
        select(Product).options(*CARD_LOADERS).where(Product.slug == slug, Product.status == "active")
    )
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found.")
    return p


@router.get("/products/{slug}", response_model=ProductDetail)
def product_detail(slug: str, db: DB):
    p = _active_product(db, slug)
    return to_detail(p, rating_stats(db, [p.id]))


@router.get("/products/{slug}/related", response_model=list[ProductCard])
def related(slug: str, db: DB, limit: int = Query(default=4, ge=1, le=12)):
    p = _active_product(db, slug)
    rows = db.scalars(
        select(Product)
        .options(*CARD_LOADERS)
        .where(Product.category_id == p.category_id, Product.id != p.id, Product.status == "active")
        .order_by(Product.popularity.desc(), func.abs(Product.price_pesewas - p.price_pesewas), Product.id)
        .limit(limit)
    ).all()
    stats = rating_stats(db, [r.id for r in rows])
    return [to_card(r, stats) for r in rows]


@router.get("/promotions", response_model=list[PromotionOut])
def promotions(db: DB, placement: str | None = Query(default=None, max_length=30)):
    now = utcnow()
    stmt = select(Promotion).where(
        Promotion.is_active.is_(True),
        or_(Promotion.starts_at.is_(None), Promotion.starts_at <= now),
        or_(Promotion.ends_at.is_(None), Promotion.ends_at >= now),
    )
    if placement:
        stmt = stmt.where(Promotion.placement == placement)
    return db.scalars(stmt.order_by(Promotion.sort_order, Promotion.id)).all()
