from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, AdminUser
from app.api.v1.admin.common import like, paginate
from app.models.commerce import Order, OrderItem, Payment
from app.models.user import User
from app.schemas.admin import (
    AdminOrderOut,
    AdminOrderPage,
    AdminOrderRow,
    PaymentAdminOut,
    PaymentAdminPage,
    StatusChangeIn,
)
from app.services.orders import TRANSITIONS, change_status, send_status_update

router = APIRouter()
ORDER_STATUSES = "^(pending_payment|paid|processing|shipped|delivered|cancelled|refunded)$"


def _payment_out(p: Payment, number: str) -> PaymentAdminOut:
    return PaymentAdminOut(id=p.id, order_number=number, reference=p.reference, amount_pesewas=p.amount_pesewas,
                           currency=p.currency, status=p.status, channel=p.channel, gateway_response=p.gateway_response,
                           paid_at=p.paid_at, created_at=p.created_at)


def _order(db, number: str) -> Order:
    o = db.scalar(select(Order).options(selectinload(Order.items), selectinload(Order.history), selectinload(Order.payments))
                  .where(Order.number == number))
    if o is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found.")
    return o


def _order_out(db, o: Order) -> AdminOrderOut:
    user = db.get(User, o.user_id)
    base = AdminOrderOut.model_validate(
        {
            **{k: getattr(o, k) for k in AdminOrderOut.model_fields if hasattr(o, k) and k not in {"items", "history", "payments"}},
            "items": o.items,
            "history": o.history,
            "customer_id": o.user_id,
            "customer_name": f"{user.first_name} {user.last_name}" if user else "",
            "coupon_code": o.coupon.code if o.coupon else None,
            "allowed_transitions": sorted(TRANSITIONS.get(o.status, set()) - {"pending_payment", "paid"}),
            "payments": [_payment_out(p, o.number) for p in o.payments],
        }
    )
    return base


@router.get("/orders", response_model=AdminOrderPage)
def list_orders(
    db: DB,
    q: str | None = Query(default=None, max_length=100),
    status_: str | None = Query(default=None, alias="status", pattern=ORDER_STATUSES),
    page: int = Query(default=1, ge=1, le=10_000),
):
    counts = select(OrderItem.order_id, func.sum(OrderItem.quantity).label("n")).group_by(OrderItem.order_id).subquery()
    stmt = (select(Order, User.first_name, User.last_name, counts.c.n)
            .join(User, User.id == Order.user_id).outerjoin(counts, counts.c.order_id == Order.id))
    if q:
        term = like(q)
        stmt = stmt.where(or_(Order.number.ilike(term, escape="\\"), Order.email.ilike(term, escape="\\"),
                              Order.ship_full_name.ilike(term, escape="\\"), Order.ship_phone.ilike(term, escape="\\")))
    if status_:
        stmt = stmt.where(Order.status == status_)
    stmt = stmt.order_by(Order.created_at.desc(), Order.id.desc())
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.execute(stmt.offset((page - 1) * 25).limit(25)).all()
    return AdminOrderPage(
        items=[AdminOrderRow(number=o.number, customer=f"{f} {last}", email=o.email, status=o.status,
                             payment_status=o.payment_status, total_pesewas=o.total_pesewas, item_count=n or 0,
                             created_at=o.created_at) for o, f, last, n in rows],
        total=total, page=page, pages=max(1, -(-total // 25)),
    )


@router.get("/orders/{number}", response_model=AdminOrderOut)
def get_order(number: str, db: DB):
    return _order_out(db, _order(db, number))


@router.post("/orders/{number}/status", response_model=AdminOrderOut)
def set_order_status(number: str, data: StatusChangeIn, request: Request, db: DB, admin: AdminUser):
    """Move an order along processing → shipped → delivered, or cancel/refund it.
    Note: 'refunded' records the refund here; the money itself is returned from the Paystack dashboard."""
    order = db.scalar(select(Order).options(selectinload(Order.items), selectinload(Order.history))
                      .where(Order.number == number).with_for_update(of=Order))
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found.")
    try:
        change_status(db, order, data.status, actor=admin, note=data.note, tracking_number=data.tracking_number)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from None
    db.commit()
    if data.notify_customer:
        user = db.get(User, order.user_id)
        send_status_update(order, user.first_name if user else "")
    db.expire_all()
    return _order_out(db, _order(db, number))


@router.get("/payments", response_model=PaymentAdminPage)
def list_payments(
    db: DB,
    status_: str | None = Query(default=None, alias="status", pattern="^(initialized|success|failed|abandoned)$"),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1, le=10_000),
):
    stmt = select(Payment).options(selectinload(Payment.order))
    if status_:
        stmt = stmt.where(Payment.status == status_)
    if q:
        stmt = stmt.join(Payment.order).where(or_(Payment.reference.ilike(like(q), escape="\\"), Order.number.ilike(like(q), escape="\\")))
    rows, total, pages = paginate(db, stmt.order_by(Payment.created_at.desc(), Payment.id.desc()), page)
    return PaymentAdminPage(items=[_payment_out(p, p.order.number) for p in rows], total=total, page=page, pages=pages)
