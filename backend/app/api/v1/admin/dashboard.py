from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.api.deps import DB
from app.db.session import aware, utcnow
from app.models.catalog import Product, ProductVariant
from app.models.commerce import Order, OrderItem
from app.models.content import NewsletterSubscriber, Review
from app.models.user import Role, User
from app.schemas.admin import RecentOrder, SeriesPoint, StatsOut, TopProduct

router = APIRouter()
LOW_STOCK = 3


@router.get("/stats", response_model=StatsOut)
def stats(db: DB, days: int = Query(default=30, ge=7, le=365)):
    """Sales figures for the last `days` days (and the period before, for comparison).
    Revenue counts orders whose payment was verified and not refunded. Ghana is on GMT, so
    UTC calendar days are local days."""
    now = utcnow()
    start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    prev_start = start - timedelta(days=days)

    paid = select(Order.created_at, Order.total_pesewas).where(Order.payment_status == "paid", Order.created_at >= prev_start)
    buckets: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    prev_revenue = prev_orders = 0
    for created_at, total in db.execute(paid):
        created_at = aware(created_at)
        if created_at >= start:
            b = buckets[created_at.date().isoformat()]
            b[0] += total
            b[1] += 1
        else:
            prev_revenue += total
            prev_orders += 1
    series = []
    for i in range(days):
        d = (start + timedelta(days=i)).date().isoformat()
        rev, n = buckets.get(d, (0, 0))
        series.append(SeriesPoint(date=d, revenue_pesewas=rev, orders=n))
    revenue = sum(p.revenue_pesewas for p in series)
    orders = sum(p.orders for p in series)

    top = db.execute(
        select(OrderItem.product_name, OrderItem.product_sku, func.sum(OrderItem.quantity), func.sum(OrderItem.line_total_pesewas))
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.payment_status == "paid", Order.created_at >= start)
        .group_by(OrderItem.product_sku, OrderItem.product_name)
        .order_by(func.sum(OrderItem.line_total_pesewas).desc())
        .limit(5)
    ).all()

    customer = select(Role.id).where(Role.name == "customer").scalar_subquery()
    active_variants = select(ProductVariant).join(Product).where(ProductVariant.is_active, Product.status == "active")
    count = lambda stmt: db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    status_counts = dict(db.execute(select(Order.status, func.count(Order.id)).where(Order.created_at >= start).group_by(Order.status)).all())
    recent = db.execute(
        select(Order.number, User.first_name, User.last_name, Order.status, Order.total_pesewas, Order.created_at)
        .join(User, User.id == Order.user_id).order_by(Order.created_at.desc(), Order.id.desc()).limit(6)
    ).all()

    return StatsOut(
        days=days,
        revenue_pesewas=revenue,
        previous_revenue_pesewas=prev_revenue,
        orders=orders,
        previous_orders=prev_orders,
        average_order_pesewas=revenue // orders if orders else 0,
        new_customers=count(select(User.id).where(User.role_id == customer, User.created_at >= start)),
        total_customers=count(select(User.id).where(User.role_id == customer)),
        awaiting_payment=count(select(Order.id).where(Order.status == "pending_payment")),
        to_fulfil=count(select(Order.id).where(Order.status.in_(["paid", "processing"]))),
        low_stock_variants=count(active_variants.where(ProductVariant.stock > 0, ProductVariant.stock <= LOW_STOCK)),
        out_of_stock_variants=count(active_variants.where(ProductVariant.stock <= 0)),
        pending_reviews=count(select(Review.id).where(Review.status == "pending")),
        newsletter_subscribers=count(select(NewsletterSubscriber.id).where(NewsletterSubscriber.unsubscribed_at.is_(None))),
        series=series,
        top_products=[TopProduct(name=n, sku=s, quantity=q or 0, revenue_pesewas=r or 0) for n, s, q, r in top],
        status_counts=status_counts,
        recent_orders=[RecentOrder(number=n, customer=f"{f} {last}".strip(), status=st, total_pesewas=t, created_at=c)
                       for n, f, last, st, t, c in recent],
    )
