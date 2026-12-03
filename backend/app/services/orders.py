"""Order lifecycle: creation from a server-priced quote, payment finalisation, status changes.

Invariants
* An order becomes `paid` ONLY in `finalize_successful_payment`, after the Paystack
  transaction has been verified server-side (reference, amount, currency, status).
* Finalisation is idempotent and runs under a row lock on the order, so a browser
  callback and a webhook arriving together cannot double-process a payment.
* Stock is decremented in the same transaction, with the variant rows locked.
"""
import logging
import secrets
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db.session import utcnow
from app.models.catalog import ProductVariant
from app.models.commerce import (
    Cart,
    Coupon,
    Order,
    OrderItem,
    OrderStatusHistory,
    Payment,
)
from app.models.user import User
from app.services import email as mail
from app.services.audit import audit
from app.services.paystack import VerifyResult
from app.services.pricing import Quote

log = logging.getLogger("nellora.orders")

# Allowed admin transitions (payment-driven transitions happen in this module only).
TRANSITIONS: dict[str, set[str]] = {
    "pending_payment": {"cancelled"},
    "paid": {"processing", "cancelled", "refunded"},
    "processing": {"shipped", "cancelled", "refunded"},
    "shipped": {"delivered", "refunded"},
    "delivered": {"refunded"},
    "cancelled": set(),
    "refunded": set(),
}

STATUS_LABELS = {
    "pending_payment": "Awaiting payment",
    "paid": "Paid",
    "processing": "Processing",
    "shipped": "Shipped",
    "delivered": "Delivered",
    "cancelled": "Cancelled",
    "refunded": "Refunded",
}


class PaymentMismatch(Exception):
    pass


def new_order_number() -> str:
    return f"NL{utcnow():%y%m%d}-{secrets.token_hex(3).upper()}"


def new_payment_reference(order_number: str) -> str:
    return f"{order_number}-{secrets.token_hex(4)}"


def create_order(db: Session, user: User, quote: Quote, address: dict, notes: str | None = None) -> Order:
    order = Order(
        number=new_order_number(),
        user_id=user.id,
        status="pending_payment",
        payment_status="unpaid",
        currency="GHS",
        subtotal_pesewas=quote.subtotal_pesewas,
        discount_pesewas=quote.discount_pesewas,
        delivery_fee_pesewas=quote.delivery_fee_pesewas,
        total_pesewas=quote.total_pesewas,
        coupon_id=quote.coupon.id if quote.coupon else None,
        email=user.email,
        ship_full_name=address["full_name"],
        ship_phone=address["phone"],
        ship_line1=address["line1"],
        ship_line2=address.get("line2"),
        ship_city=address["city"],
        ship_region=address["region"],
        ship_digital_address=address.get("digital_address"),
        notes=notes,
    )
    for line in quote.lines:
        order.items.append(
            OrderItem(
                product_id=line.product_id,
                variant_id=line.variant_id,
                product_name=line.name,
                product_sku=line.product_sku,
                size_label=line.size,
                colour_name=line.colour,
                image_url=line.image,
                unit_price_pesewas=line.unit_price_pesewas,
                quantity=line.quantity,
                line_total_pesewas=line.line_total_pesewas,
            )
        )
    order.history.append(OrderStatusHistory(status="pending_payment", note="Order placed"))
    db.add(order)
    db.flush()
    return order


def add_payment(db: Session, order: Order) -> Payment:
    payment = Payment(
        order_id=order.id,
        reference=new_payment_reference(order.number),
        amount_pesewas=order.total_pesewas,
        currency=order.currency,
        status="initialized",
    )
    db.add(payment)
    db.flush()
    return payment


def _lock_order(db: Session, order_id: int) -> Order:
    return db.scalar(select(Order).where(Order.id == order_id).with_for_update(of=Order).execution_options(populate_existing=True))


def finalize_successful_payment(db: Session, payment: Payment, result: VerifyResult, source: str) -> tuple[Order, bool]:
    """Mark the order paid after checking the verified transaction. Idempotent. Caller commits.

    Returns (order, newly_paid). newly_paid is True only for the one request that confirmed the
    payment, so the caller sends the confirmation email once even when the webhook and the
    shopper's return arrive at the same moment.
    """
    if result.status != "success":
        raise PaymentMismatch(f"status={result.status}")
    if result.reference != payment.reference:
        raise PaymentMismatch("reference mismatch")
    if result.currency.upper() != payment.currency:
        raise PaymentMismatch(f"currency {result.currency}")
    if result.amount != payment.amount_pesewas:
        raise PaymentMismatch(f"amount {result.amount} != {payment.amount_pesewas}")

    order = _lock_order(db, payment.order_id)
    # Another request may have confirmed this payment while we waited for the lock: re-read it.
    db.refresh(payment)
    if payment.status == "success":
        return order, False  # already processed (webhook + redirect, retries…)

    payment.status = "success"
    payment.channel = result.channel
    payment.provider_transaction_id = result.transaction_id
    payment.gateway_response = result.gateway_response
    payment.paid_at = _parse_ts(result.paid_at) or utcnow()
    payment.raw = result.raw

    if order.payment_status == "paid":
        # A second, different successful payment for an already-paid order: keep it for refund.
        audit(db, "payment.duplicate", entity_type="order", entity_id=order.number,
              note=f"Extra successful payment {payment.reference}; refund required")
        return order, False

    was_cancelled = order.status == "cancelled"
    order.payment_status = "paid"
    order.status = "paid"
    note = f"Payment confirmed ({result.channel or 'paystack'}) via {source}"
    if was_cancelled:
        note += " — order had been cancelled; please review"
    order.history.append(OrderStatusHistory(status="paid", note=note))

    shortfalls = _commit_stock(db, order)
    if shortfalls:
        order.notes = ((order.notes or "") + f"\n[stock] Insufficient stock for: {', '.join(shortfalls)}").strip()
        audit(db, "order.stock_shortfall", entity_type="order", entity_id=order.number,
              changes={"items": shortfalls}, note="Paid order needs attention")
    if order.coupon_id:
        db.execute(update(Coupon).where(Coupon.id == order.coupon_id).values(used_count=Coupon.used_count + 1))
    # The bag has been bought: empty the customer's server cart.
    cart = db.scalar(select(Cart).where(Cart.user_id == order.user_id))
    if cart:
        cart.items.clear()
    audit(db, "payment.success", entity_type="order", entity_id=order.number,
          changes={"reference": payment.reference, "amount": payment.amount_pesewas, "source": source})
    return order, True


def _commit_stock(db: Session, order: Order) -> list[str]:
    if order.stock_committed:
        return []
    shortfalls = []
    variant_ids = sorted(i.variant_id for i in order.items if i.variant_id)
    variants = {
        v.id: v
        for v in db.scalars(
            select(ProductVariant).where(ProductVariant.id.in_(variant_ids)).with_for_update(of=ProductVariant)
        ).all()
    }
    for item in order.items:
        v = variants.get(item.variant_id or -1)
        if v is None or v.stock < item.quantity:
            shortfalls.append(f"{item.product_name} ({item.size_label}) x{item.quantity}")
            if v is not None:
                v.stock = 0
            continue
        v.stock -= item.quantity
    order.stock_committed = True
    return shortfalls


def record_failed_payment(db: Session, payment: Payment, result: VerifyResult) -> None:
    if payment.status == "success":
        return
    payment.status = "abandoned" if result.status == "abandoned" else "failed"
    payment.gateway_response = result.gateway_response
    payment.raw = result.raw


def change_status(db: Session, order: Order, new_status: str, *, actor: User, note: str | None = None,
                  tracking_number: str | None = None) -> None:
    allowed = TRANSITIONS.get(order.status, set())
    if new_status not in allowed:
        raise ValueError(f"Cannot change an order from {STATUS_LABELS[order.status]} to {STATUS_LABELS.get(new_status, new_status)}.")
    old = order.status
    order.status = new_status
    if new_status == "refunded":
        order.payment_status = "refunded"
    if tracking_number is not None:
        order.tracking_number = tracking_number or None
    if new_status in {"cancelled", "refunded"} and order.stock_committed:
        _restock(db, order)
    order.history.append(OrderStatusHistory(status=new_status, note=note, created_by_id=actor.id))
    audit(db, "order.status_changed", actor_id=actor.id, entity_type="order", entity_id=order.number,
          changes={"from": old, "to": new_status, "tracking_number": tracking_number, "note": note})


def _restock(db: Session, order: Order) -> None:
    ids = [i.variant_id for i in order.items if i.variant_id]
    variants = {v.id: v for v in db.scalars(select(ProductVariant).where(ProductVariant.id.in_(ids)).with_for_update(of=ProductVariant))}
    for item in order.items:
        if item.variant_id in variants:
            variants[item.variant_id].stock += item.quantity
    order.stock_committed = False


def _money(p: int) -> str:
    return f"GH₵{p / 100:,.2f}"


def send_payment_confirmation(order: Order, first_name: str) -> None:
    lines = [f"Hi {first_name},", f"Thank you! We've received your payment of {_money(order.total_pesewas)} for order {order.number}."]
    lines += [f"• {i.product_name} ({i.size_label}) × {i.quantity} — {_money(i.line_total_pesewas)}" for i in order.items]
    lines.append(f"Delivering to: {order.ship_full_name}, {order.ship_line1}, {order.ship_city}, {order.ship_region}.")
    lines.append("We'll email you again when your order ships.")
    mail.send_order_email(order.email, f"Order confirmed — {order.number}", "Thank you for your order", lines, order.number)


def send_status_update(order: Order, first_name: str) -> None:
    label = STATUS_LABELS[order.status]
    lines = [f"Hi {first_name},", f"Your order {order.number} is now: {label}."]
    if order.status == "shipped" and order.tracking_number:
        lines.append(f"Tracking number: {order.tracking_number}")
    mail.send_order_email(order.email, f"Order {order.number}: {label}", f"Order update: {label}", lines, order.number)


def _parse_ts(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None
