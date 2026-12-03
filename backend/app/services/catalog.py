"""Catalogue queries and serialisation shared by the storefront and admin APIs."""
from sqlalchemy import Select, and_, exists, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.catalog import Category, Product, ProductVariant, Size
from app.models.content import Review
from app.schemas.catalog import (
    LOW_STOCK_THRESHOLD,
    CategoryRef,
    ImageOut,
    ProductCard,
    ProductDetail,
    ProductQuery,
    VariantOut,
    absolute_media,
    thumb_url,
)


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def category_ids_for(db: Session, slug: str) -> list[int]:
    """The category itself plus its direct children (departments contain sub-categories)."""
    cat = db.scalar(select(Category).where(Category.slug == slug, Category.is_active.is_(True)))
    if cat is None:
        return []
    child_ids = db.scalars(select(Category.id).where(Category.parent_id == cat.id)).all()
    return [cat.id, *child_ids]


def build_product_query(db: Session, q: ProductQuery, *, include_inactive: bool = False) -> Select:
    stmt = select(Product).join(Product.category)
    if not include_inactive:
        stmt = stmt.where(Product.status == "active", Category.is_active.is_(True))
    if q.q:
        like = f"%{_escape_like(q.q.strip())}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(like, escape="\\"),
                Product.description.ilike(like, escape="\\"),
                Category.name.ilike(like, escape="\\"),
                Product.sku.ilike(like, escape="\\"),
            )
        )
    if q.category:
        stmt = stmt.where(Product.category_id.in_(category_ids_for(db, q.category) or [-1]))
    if q.min_price is not None:
        stmt = stmt.where(Product.price_pesewas >= round(q.min_price * 100))
    if q.max_price is not None:
        stmt = stmt.where(Product.price_pesewas <= round(q.max_price * 100))
    if q.featured is not None:
        stmt = stmt.where(Product.is_featured.is_(q.featured))
    if q.bestseller is not None:
        stmt = stmt.where(Product.is_bestseller.is_(q.bestseller))
    if q.size or q.in_stock:
        cond = [ProductVariant.product_id == Product.id, ProductVariant.is_active.is_(True), ProductVariant.stock > 0]
        if q.size:
            cond.append(ProductVariant.size_id.in_(select(Size.id).where(Size.code == q.size.upper())))
        stmt = stmt.where(exists().where(and_(*cond)))
    order = {
        "newest": [Product.created_at.desc(), Product.id.desc()],
        "price_asc": [Product.price_pesewas.asc(), Product.id],
        "price_desc": [Product.price_pesewas.desc(), Product.id],
        "popular": [Product.popularity.desc(), Product.is_bestseller.desc(), Product.id],
        "name": [Product.name.asc(), Product.id],
    }[q.sort]
    return stmt.order_by(*order)


def rating_stats(db: Session, product_ids: list[int]) -> dict[int, tuple[float, int]]:
    if not product_ids:
        return {}
    rows = db.execute(
        select(Review.product_id, func.avg(Review.rating), func.count(Review.id))
        .where(Review.product_id.in_(product_ids), Review.status == "approved")
        .group_by(Review.product_id)
    ).all()
    return {pid: (round(float(avg), 1), int(cnt)) for pid, avg, cnt in rows}


def _department(p: Product) -> CategoryRef | None:
    cat = p.category
    top = cat.parent if cat.parent_id else cat
    return CategoryRef(slug=top.slug, name=top.name) if top else None


def to_card(p: Product, stats: dict[int, tuple[float, int]] | None = None) -> ProductCard:
    first = p.images[0].url if p.images else None
    avg, cnt = (stats or {}).get(p.id, (None, 0))
    return ProductCard(
        id=p.id,
        sku=p.sku,
        slug=p.slug,
        name=p.name,
        price_pesewas=p.price_pesewas,
        compare_at_pesewas=p.compare_at_pesewas,
        category=CategoryRef(slug=p.category.slug, name=p.category.name),
        department=_department(p),
        image=absolute_media(first),
        thumbnail=absolute_media(thumb_url(first)),
        in_stock=any(v.is_active and v.stock > 0 for v in p.variants),
        is_featured=p.is_featured,
        is_bestseller=p.is_bestseller,
        rating_average=avg,
        rating_count=cnt,
        created_at=p.created_at,
    )


def to_detail(p: Product, stats=None) -> ProductDetail:
    variants = sorted((v for v in p.variants if v.is_active), key=lambda v: (v.size.sort_order, v.id))
    return ProductDetail(
        **to_card(p, stats).model_dump(),
        description=p.description,
        images=[ImageOut.model_validate(i) for i in p.images],
        variants=[
            VariantOut(
                variant_id=v.id,
                size=v.size.code,
                size_label=v.size.label,
                colour=v.colour.name if v.colour else None,
                available=v.stock > 0,
                low_stock=0 < v.stock <= LOW_STOCK_THRESHOLD,
            )
            for v in variants
        ],
    )


CARD_LOADERS = (selectinload(Product.images), selectinload(Product.variants))
