import csv
import io
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, AdminUser
from app.api.v1.admin.common import changed, get_or_404, paginate
from app.core.config import get_settings
from app.models.catalog import Product
from app.models.commerce import Coupon, Order
from app.models.content import NewsletterSubscriber, Promotion, Review
from app.schemas.admin import (
    CouponIn,
    CouponOut,
    CouponUpdate,
    PromotionAdminOut,
    PromotionIn,
    PromotionUpdate,
    ReviewAdminOut,
    ReviewAdminPage,
    ReviewModerateIn,
    SubscriberOut,
    SubscriberPage,
)
from app.schemas.catalog import absolute_media
from app.services.audit import audit
from app.services.images import BANNER_SIZES, ImageRejected, delete_image, save_image

router = APIRouter()


# ---------------------------------------------------------------- coupons
@router.get("/coupons", response_model=list[CouponOut])
def list_coupons(db: DB):
    return db.scalars(select(Coupon).order_by(Coupon.is_active.desc(), Coupon.created_at.desc())).all()


@router.post("/coupons", response_model=CouponOut, status_code=201)
def create_coupon(data: CouponIn, request: Request, db: DB, admin: AdminUser):
    if db.scalar(select(Coupon.id).where(Coupon.code == data.code)):
        raise HTTPException(status.HTTP_409_CONFLICT, "This code already exists.")
    c = Coupon(**data.model_dump())
    db.add(c)
    audit(db, "coupon.created", actor_id=admin.id, entity_type="coupon", entity_id=c.code, request=request,
          changes=data.model_dump(mode="json"))
    db.commit()
    return c


@router.patch("/coupons/{coupon_id}", response_model=CouponOut)
def update_coupon(coupon_id: int, data: CouponUpdate, request: Request, db: DB, admin: AdminUser):
    c = get_or_404(db, Coupon, coupon_id, "Coupon")
    values = data.model_dump(exclude_unset=True)
    if c.kind == "percent" and values.get("value", 0) > 90:
        raise HTTPException(422, "A percentage discount can be at most 90%.")
    diff = changed(c, values)
    if diff:
        audit(db, "coupon.updated", actor_id=admin.id, entity_type="coupon", entity_id=c.code, request=request, changes=diff)
        db.commit()
    return c


@router.delete("/coupons/{coupon_id}", status_code=204)
def delete_coupon(coupon_id: int, request: Request, db: DB, admin: AdminUser):
    c = get_or_404(db, Coupon, coupon_id, "Coupon")
    if c.used_count or db.scalar(select(Order.id).where(Order.coupon_id == c.id).limit(1)):
        raise HTTPException(status.HTTP_409_CONFLICT, "This code has been used on orders. Deactivate it instead.")
    audit(db, "coupon.deleted", actor_id=admin.id, entity_type="coupon", entity_id=c.code, request=request)
    db.delete(c)
    db.commit()


# ---------------------------------------------------------------- promotions
def _promo_out(p: Promotion) -> PromotionAdminOut:
    out = PromotionAdminOut.model_validate(p)
    out.image_url = absolute_media(p.image_url)
    return out


@router.get("/promotions", response_model=list[PromotionAdminOut])
def list_promotions(db: DB):
    return [_promo_out(p) for p in db.scalars(select(Promotion).order_by(Promotion.placement, Promotion.sort_order))]


@router.post("/promotions", response_model=PromotionAdminOut, status_code=201)
def create_promotion(data: PromotionIn, request: Request, db: DB, admin: AdminUser):
    p = Promotion(**data.model_dump())
    db.add(p)
    db.flush()
    audit(db, "promotion.created", actor_id=admin.id, entity_type="promotion", entity_id=p.id, request=request,
          changes=data.model_dump(mode="json"))
    db.commit()
    return _promo_out(p)


@router.patch("/promotions/{promo_id}", response_model=PromotionAdminOut)
def update_promotion(promo_id: int, data: PromotionUpdate, request: Request, db: DB, admin: AdminUser):
    p = get_or_404(db, Promotion, promo_id, "Promotion")
    diff = changed(p, data.model_dump(exclude_unset=True))
    if diff:
        audit(db, "promotion.updated", actor_id=admin.id, entity_type="promotion", entity_id=p.id, request=request, changes=diff)
        db.commit()
    return _promo_out(p)


@router.post("/promotions/{promo_id}/images", response_model=PromotionAdminOut)
def upload_promotion_image(promo_id: int, request: Request, db: DB, admin: AdminUser, file: Annotated[UploadFile, File()]):
    p = get_or_404(db, Promotion, promo_id, "Promotion")
    data = file.file.read(get_settings().max_upload_bytes + 1)
    try:
        url = save_image(data, "promotions", "promo", sizes=BANNER_SIZES)
    except ImageRejected as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from None
    old, p.image_url = p.image_url, url
    audit(db, "promotion.image_changed", actor_id=admin.id, entity_type="promotion", entity_id=p.id, request=request,
          changes={"image_url": [old, url]})
    db.commit()
    delete_image(old)
    return _promo_out(p)


@router.delete("/promotions/{promo_id}", status_code=204)
def delete_promotion(promo_id: int, request: Request, db: DB, admin: AdminUser):
    p = get_or_404(db, Promotion, promo_id, "Promotion")
    image = p.image_url
    audit(db, "promotion.deleted", actor_id=admin.id, entity_type="promotion", entity_id=p.id, request=request,
          changes={"title": p.title})
    db.delete(p)
    db.commit()
    delete_image(image)


# ---------------------------------------------------------------- reviews
@router.get("/reviews", response_model=ReviewAdminPage)
def list_reviews(
    db: DB,
    status_: str | None = Query(default="pending", alias="status", pattern="^(pending|approved|rejected|all)$"),
    page: int = Query(default=1, ge=1, le=10_000),
):
    stmt = select(Review).options(selectinload(Review.user))
    if status_ != "all":
        stmt = stmt.where(Review.status == status_)
    rows, total, pages = paginate(db, stmt.order_by(Review.created_at.desc(), Review.id.desc()), page)
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_({r.product_id for r in rows})))}
    return ReviewAdminPage(
        items=[ReviewAdminOut(id=r.id, rating=r.rating, title=r.title, body=r.body, status=r.status,
                              verified_purchase=r.verified_purchase,
                              author_name=f"{r.user.first_name} {r.user.last_name}" if r.user else "",
                              author_email=r.user.email if r.user else "",
                              product_name=products[r.product_id].name, product_slug=products[r.product_id].slug,
                              created_at=r.created_at) for r in rows],
        total=total, page=page, pages=pages,
    )


@router.patch("/reviews/{review_id}", status_code=204)
def moderate_review(review_id: int, data: ReviewModerateIn, request: Request, db: DB, admin: AdminUser):
    r = get_or_404(db, Review, review_id, "Review")
    if r.status != data.status:
        audit(db, "review.moderated", actor_id=admin.id, entity_type="review", entity_id=r.id, request=request,
              changes={"status": [r.status, data.status]})
        r.status = data.status
        db.commit()


@router.delete("/reviews/{review_id}", status_code=204)
def delete_review(review_id: int, request: Request, db: DB, admin: AdminUser):
    r = get_or_404(db, Review, review_id, "Review")
    audit(db, "review.deleted", actor_id=admin.id, entity_type="review", entity_id=r.id, request=request,
          changes={"rating": r.rating, "title": r.title})
    db.delete(r)
    db.commit()


# ---------------------------------------------------------------- newsletter
def _active_subscribers():
    return select(NewsletterSubscriber).where(NewsletterSubscriber.unsubscribed_at.is_(None))


@router.get("/newsletter", response_model=SubscriberPage)
def list_subscribers(db: DB, page: int = Query(default=1, ge=1, le=10_000)):
    rows, total, pages = paginate(db, _active_subscribers().order_by(NewsletterSubscriber.created_at.desc()), page, size=50)
    return SubscriberPage(items=[SubscriberOut(email=s.email, created_at=s.created_at) for s in rows],
                          total=total, page=page, pages=pages)


def _csv_safe(value: str) -> str:
    # Stop spreadsheet apps treating a cell as a formula (CSV injection).
    return "'" + value if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


@router.get("/newsletter/export")
def export_subscribers(request: Request, db: DB, admin: AdminUser):
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["email", "subscribed_at"])
    for s in db.scalars(_active_subscribers().order_by(NewsletterSubscriber.created_at)):
        writer.writerow([_csv_safe(s.email), s.created_at.isoformat()])
    audit(db, "newsletter.exported", actor_id=admin.id, request=request)
    db.commit()
    return Response(buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="nellyshop-subscribers.csv"', "Cache-Control": "no-store"})
