"""Checkout, Paystack payment verification and webhook, and customer order history."""
import json
import logging
import math
import re

from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.api.deps import DB, CurrentUser
from app.api.v1.cart import cart_items, get_or_create_cart, quote_out
from app.core.config import get_settings
from app.core.rate_limit import enforce
from app.db.session import utcnow
from app.models.commerce import Order, Payment, PaymentEvent
from app.models.user import Address, User
from app.schemas.commerce import (
    CheckoutIn,
    CheckoutOut,
    CheckoutSummaryOut,
    OrderOut,
    OrderPage,
    OrderSummaryOut,
    PaymentStatusOut,
)
from app.services import paystack
from app.services.audit import audit
from app.services.orders import (
    PaymentMismatch,
    add_payment,
    change_status,
    create_order,
    finalize_successful_payment,
    record_failed_payment,
    send_payment_confirmation,
)
from app.services.pricing import price_items

log = logging.getLogger("nellora.checkout")
router = APIRouter(tags=["checkout"])
REFERENCE_RE = re.compile(r"^[A-Za-z0-9._-]{6,100}$")


def _callback_url(client: str) -> str:
    s = get_settings()
    if client == "mobile":
        return f"{s.frontend_url}/checkout/callback?app=1"
    return f"{s.frontend_url}/checkout/callback"


def _start_payment(db, order: Order, user: User, client: str) -> CheckoutOut:
    payment = add_payment(db, order)
    db.commit()
    try:
        init = paystack.initialize(
            email=user.email,
            amount_pesewas=payment.amount_pesewas,
            reference=payment.reference,
            callback_url=_callback_url(client),
            metadata={"order_number": order.number, "user_id": user.id,
                      "cancel_action": f"{get_settings().frontend_url}/checkout/callback?reference={payment.reference}"},
        )
    except paystack.PaystackError as e:
        payment.status = "failed"
        payment.gateway_response = str(e)[:255]
        db.commit()
        log.warning("Paystack initialize failed for %s: %s", order.number, e)
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "We couldn't start the payment. Your order is saved — please try again from your orders page.",
        ) from None
    return CheckoutOut(order_number=order.number, reference=payment.reference,
                       authorization_url=init.authorization_url, total_pesewas=payment.amount_pesewas)


@router.get("/checkout/summary", response_model=CheckoutSummaryOut)
def checkout_summary(user: CurrentUser, db: DB, coupon_code: str | None = Query(default=None, max_length=40)):
    cart = get_or_create_cart(db, user)
    db.commit()
    q = quote_out(price_items(db, cart_items(cart), coupon_code))
    return CheckoutSummaryOut(**q.model_dump(),
                              email_verification_required=get_settings().require_verified_email_for_checkout)


@router.post("/checkout", response_model=CheckoutOut, status_code=201)
def checkout(data: CheckoutIn, request: Request, user: CurrentUser, db: DB):
    enforce(f"checkout:{user.id}", 10, 600)
    s = get_settings()
    if s.require_verified_email_for_checkout and not user.email_verified:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Please confirm your email address before checking out.")

    # 1) Delivery address: a saved address of THIS user, or a new one.
    if data.address_id is not None:
        addr = db.scalar(select(Address).where(Address.id == data.address_id, Address.user_id == user.id))
        if addr is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Address not found.")
        address = {k: getattr(addr, k) for k in ("full_name", "phone", "line1", "line2", "city", "region", "digital_address")}
    elif data.address is not None:
        address = data.address.model_dump(exclude={"is_default"})
        if data.save_address:
            count = db.scalar(select(func.count(Address.id)).where(Address.user_id == user.id)) or 0
            if count < 10:
                db.add(Address(user_id=user.id, **address, is_default=count == 0))
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please choose a delivery address.")

    # 2) Re-price the server-side cart from the database.
    cart = get_or_create_cart(db, user)
    quote = price_items(db, cart_items(cart), data.coupon_code)
    if not quote.lines:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your bag is empty.")
    if data.coupon_code and quote.coupon_error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, quote.coupon_error)
    if not quote.ok:
        raise HTTPException(status.HTTP_409_CONFLICT, "Some items in your bag have changed. Please review your bag.")

    # 3) Pending order with a snapshot of items, prices and address.
    order = create_order(db, user, quote, address, data.notes)
    audit(db, "order.created", actor_id=user.id, entity_type="order", entity_id=order.number,
          changes={"total": order.total_pesewas}, request=request)
    # 4) Initialise the Paystack transaction for the SERVER-calculated amount.
    return _start_payment(db, order, user, data.client)


def _own_order(db, user: User, number: str) -> Order:
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.history))
        .where(Order.number == number, Order.user_id == user.id)
    )
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found.")
    return order


@router.post("/orders/{number}/pay", response_model=CheckoutOut)
def retry_payment(number: str, user: CurrentUser, db: DB):
    enforce(f"checkout:{user.id}", 10, 600)
    order = _own_order(db, user, number)
    if order.status != "pending_payment":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This order does not need payment.")
    return _start_payment(db, order, user, "web")


def verify_and_apply(db, payment: Payment, source: str) -> str:
    """Verify with Paystack and update the order. Returns the payment outcome."""
    if payment.status == "success":
        return "success"
    try:
        result = paystack.verify(payment.reference)
    except paystack.PaystackError:
        return "pending"
    if result.status == "success":
        try:
            order, newly_paid = finalize_successful_payment(db, payment, result, source)
        except PaymentMismatch as e:
            payment.status = "failed"
            payment.gateway_response = f"Verification mismatch: {e}"[:255]
            audit(db, "payment.mismatch", entity_type="payment", entity_id=payment.reference, note=str(e))
            db.commit()
            log.error("Payment %s failed verification: %s", payment.reference, e)
            return "failed"
        db.commit()
        if newly_paid:
            user = db.get(User, order.user_id)
            send_payment_confirmation(order, user.first_name if user else "")
        return "success"
    if result.status in {"failed", "abandoned", "reversed"}:
        record_failed_payment(db, payment, result)
        db.commit()
        return "failed" if result.status != "abandoned" else "abandoned"
    return "pending"


MESSAGES = {
    "success": "Payment received — thank you! Your order is confirmed.",
    "failed": "The payment was not successful. You have not been charged; you can try again.",
    "abandoned": "The payment was not completed. You can try again from your order.",
    "pending": "We're waiting for confirmation from Paystack. This page will update shortly.",
}


@router.get("/payments/verify/{reference}", response_model=PaymentStatusOut)
def verify_payment(reference: str, user: CurrentUser, db: DB):
    """Called after the Paystack redirect. The redirect itself proves nothing — we ask Paystack."""
    if not REFERENCE_RE.fullmatch(reference):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found.")
    enforce(f"verify:{user.id}", 30, 60)
    payment = db.scalar(select(Payment).join(Payment.order).where(Payment.reference == reference, Order.user_id == user.id))
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found.")
    outcome = verify_and_apply(db, payment, "callback")
    order = db.get(Order, payment.order_id)
    db.refresh(order)
    return PaymentStatusOut(order_number=order.number, order_status=order.status, payment_status=order.payment_status,
                            payment=outcome, message=MESSAGES[outcome])


@router.post("/payments/paystack/webhook", include_in_schema=False)
async def paystack_webhook(request: Request, db: DB):
    raw = await request.body()
    if not paystack.valid_signature(raw, request.headers.get("x-paystack-signature")):
        audit(db, "webhook.bad_signature", note=request.client.host if request.client else None)
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid signature")
    try:
        event = json.loads(raw)
        etype = str(event.get("event", ""))
        data = event.get("data") or {}
        reference = str(data.get("reference") or "")
    except (ValueError, AttributeError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Bad payload") from None

    key = f"{etype}:{data.get('id') or reference}"
    db.add(PaymentEvent(event_key=key[:200], event_type=etype[:60], reference=reference[:100] or None,
                        payload={k: data.get(k) for k in ("id", "reference", "status", "amount", "currency")}))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return Response(status_code=200)  # duplicate delivery: already handled

    if etype == "charge.success" and REFERENCE_RE.fullmatch(reference):
        payment = db.scalar(select(Payment).where(Payment.reference == reference))
        if payment is not None:
            # Defence in depth: re-verify via the API rather than trusting the webhook body.
            verify_and_apply(db, payment, "webhook")
    elif etype in {"refund.processed"}:
        audit(db, "payment.refund_event", entity_type="payment", entity_id=reference, note=etype)
    ev = db.scalar(select(PaymentEvent).where(PaymentEvent.event_key == key[:200]))
    if ev:
        ev.processed_at = utcnow()
    db.commit()
    return Response(status_code=200)


# ---------------- customer orders ----------------

@router.get("/orders", response_model=OrderPage)
def my_orders(user: CurrentUser, db: DB, page: int = Query(default=1, ge=1, le=1000)):
    size = 10
    total = db.scalar(select(func.count(Order.id)).where(Order.user_id == user.id)) or 0
    rows = db.scalars(
        select(Order).options(selectinload(Order.items)).where(Order.user_id == user.id)
        .order_by(Order.created_at.desc(), Order.id.desc()).offset((page - 1) * size).limit(size)
    ).all()
    return OrderPage(
        items=[OrderSummaryOut(number=o.number, status=o.status, payment_status=o.payment_status,
                               total_pesewas=o.total_pesewas, item_count=sum(i.quantity for i in o.items),
                               created_at=o.created_at) for o in rows],
        total=total, page=page, pages=max(1, math.ceil(total / size)),
    )


@router.get("/orders/{number}", response_model=OrderOut)
def my_order(number: str, user: CurrentUser, db: DB):
    order = _own_order(db, user, number)
    out = OrderOut.model_validate(order)
    out.notes = None  # internal notes (e.g. stock issues) are for staff only
    return out


@router.post("/orders/{number}/cancel", response_model=OrderOut)
def cancel_order(number: str, user: CurrentUser, db: DB):
    order = _own_order(db, user, number)
    if order.status != "pending_payment":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only unpaid orders can be cancelled online. Please contact us.")
    # Last check with Paystack so we never cancel an order that was actually paid.
    for p in list(order.payments):
        if p.status == "initialized" and verify_and_apply(db, p, "cancel-check") == "success":
            raise HTTPException(status.HTTP_409_CONFLICT, "This order has just been paid and can no longer be cancelled.")
    db.refresh(order)
    change_status(db, order, "cancelled", actor=user, note="Cancelled by customer")
    db.commit()
    return my_order(number, user, db)
