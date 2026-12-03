from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, CurrentUser
from app.core.rate_limit import enforce
from app.models.catalog import Product
from app.models.commerce import Order, OrderItem
from app.models.content import Review
from app.schemas.commerce import ReviewIn, ReviewOut, ReviewPage

router = APIRouter(tags=["reviews"])


def review_out(r: Review, product: Product | None = None) -> ReviewOut:
    # Public display name: first name + last initial (never the email).
    author = f"{r.user.first_name} {r.user.last_name[:1]}." if r.user else "Customer"
    return ReviewOut(id=r.id, rating=r.rating, title=r.title, body=r.body, author=author,
                     verified_purchase=r.verified_purchase, created_at=r.created_at,
                     product_name=product.name if product else None, product_slug=product.slug if product else None)


def _product(db, slug: str) -> Product:
    p = db.scalar(select(Product).where(Product.slug == slug, Product.status == "active"))
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found.")
    return p


@router.get("/products/{slug}/reviews", response_model=ReviewPage)
def list_reviews(slug: str, db: DB):
    p = _product(db, slug)
    rows = db.scalars(
        select(Review).where(Review.product_id == p.id, Review.status == "approved").order_by(Review.created_at.desc()).limit(50)
    ).all()
    dist = dict.fromkeys(range(1, 6), 0)
    for rating, count in db.execute(
        select(Review.rating, func.count()).where(Review.product_id == p.id, Review.status == "approved").group_by(Review.rating)
    ):
        dist[rating] = count
    total = sum(dist.values())
    avg = round(sum(k * v for k, v in dist.items()) / total, 1) if total else None
    return ReviewPage(items=[review_out(r) for r in rows], average=avg, count=total, distribution=dist)


@router.post("/products/{slug}/reviews", response_model=ReviewOut, status_code=201)
def create_review(slug: str, data: ReviewIn, user: CurrentUser, db: DB):
    enforce(f"review:{user.id}", 10, 3600)
    p = _product(db, slug)
    if db.scalar(select(Review.id).where(Review.product_id == p.id, Review.user_id == user.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "You have already reviewed this product.")
    bought = db.scalar(
        select(OrderItem.id).join(Order).where(
            Order.user_id == user.id, OrderItem.product_id == p.id, Order.payment_status == "paid"
        ).limit(1)
    )
    r = Review(product_id=p.id, user_id=user.id, rating=data.rating, title=data.title, body=data.body,
               status="pending", verified_purchase=bool(bought))
    db.add(r)
    db.commit()
    db.refresh(r)
    return review_out(r)


@router.get("/reviews/highlights", response_model=list[ReviewOut])
def highlights(db: DB, limit: int = Query(default=6, ge=1, le=12)):
    """Real, approved, 4–5 star reviews with text — used for homepage testimonials."""
    rows = db.scalars(
        select(Review).options(selectinload(Review.user))
        .where(Review.status == "approved", Review.rating >= 4, Review.body != "")
        .order_by(Review.created_at.desc()).limit(limit)
    ).all()
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_([r.product_id for r in rows])))}
    return [review_out(r, products.get(r.product_id)) for r in rows]
