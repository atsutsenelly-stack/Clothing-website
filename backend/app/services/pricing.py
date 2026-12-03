"""Server-side pricing — the ONLY place totals are calculated.

Clients send variant IDs and quantities; prices, stock, discounts and delivery fees
always come from the database and settings, never from the request.
"""
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.db.session import aware, utcnow
from app.models.catalog import Product, ProductVariant
from app.models.commerce import Coupon
from app.schemas.catalog import absolute_media, thumb_url

MAX_LINES = 50
MAX_QTY = 20


@dataclass
class QuoteLine:
    variant_id: int
    product_id: int
    product_slug: str
    product_sku: str
    name: str
    size: str
    colour: str | None
    image: str | None
    unit_price_pesewas: int
    quantity: int
    line_total_pesewas: int
    available: bool
    stock_ok: bool
    problem: str | None = None


@dataclass
class Quote:
    lines: list[QuoteLine] = field(default_factory=list)
    subtotal_pesewas: int = 0
    discount_pesewas: int = 0
    delivery_fee_pesewas: int = 0
    total_pesewas: int = 0
    coupon: Coupon | None = None
    coupon_error: str | None = None
    problems: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return bool(self.lines) and not self.problems and all(not line.problem for line in self.lines)


def normalise_items(items: list[tuple[int, int]]) -> list[tuple[int, int]]:
    """Merge duplicate variants and clamp quantities."""
    merged: dict[int, int] = {}
    for variant_id, qty in items:
        merged[variant_id] = merged.get(variant_id, 0) + qty
    return [(v, max(1, min(MAX_QTY, q))) for v, q in list(merged.items())[:MAX_LINES]]


def coupon_problem(coupon: Coupon | None, subtotal: int, now: datetime | None = None) -> str | None:
    now = now or utcnow()
    if coupon is None or not coupon.is_active:
        return "This discount code is not valid."
    if coupon.starts_at and aware(coupon.starts_at) > now:
        return "This discount code is not active yet."
    if coupon.ends_at and aware(coupon.ends_at) < now:
        return "This discount code has expired."
    if coupon.max_uses is not None and coupon.used_count >= coupon.max_uses:
        return "This discount code has been fully used."
    if subtotal < coupon.min_subtotal_pesewas:
        return f"Spend at least GH₵{coupon.min_subtotal_pesewas / 100:,.2f} to use this code."
    return None


def coupon_discount(coupon: Coupon, subtotal: int) -> int:
    if coupon.kind == "percent":
        return min(subtotal, (subtotal * min(coupon.value, 100)) // 100)
    return min(subtotal, coupon.value)


def delivery_fee(subtotal_after_discount: int) -> int:
    s = get_settings()
    if subtotal_after_discount <= 0:
        return 0
    if s.free_delivery_threshold_pesewas and subtotal_after_discount >= s.free_delivery_threshold_pesewas:
        return 0
    return s.delivery_fee_pesewas


def price_items(db: Session, items: list[tuple[int, int]], coupon_code: str | None = None) -> Quote:
    quote = Quote()
    items = normalise_items(items)
    if not items:
        return quote
    variants = {
        v.id: v
        for v in db.scalars(
            select(ProductVariant)
            .options(selectinload(ProductVariant.product).selectinload(Product.images))
            .where(ProductVariant.id.in_([i[0] for i in items]))
        ).all()
    }
    for variant_id, qty in items:
        v = variants.get(variant_id)
        if v is None:
            quote.problems.append("An item in your bag is no longer available and was removed.")
            continue
        p = v.product
        available = v.is_active and p.status == "active"
        stock_ok = available and v.stock >= qty
        problem = None
        if not available:
            problem = "No longer available"
        elif v.stock <= 0:
            problem = "Sold out in this size"
        elif not stock_ok:
            problem = f"Only {v.stock} left in this size"
        img = p.images[0].url if p.images else None
        quote.lines.append(
            QuoteLine(
                variant_id=v.id,
                product_id=p.id,
                product_slug=p.slug,
                product_sku=p.sku,
                name=p.name,
                size=v.size.label,
                colour=v.colour.name if v.colour else None,
                image=absolute_media(thumb_url(img)),
                unit_price_pesewas=p.price_pesewas,
                quantity=qty,
                line_total_pesewas=p.price_pesewas * qty,
                available=available,
                stock_ok=stock_ok,
                problem=problem,
            )
        )
    quote.subtotal_pesewas = sum(line.line_total_pesewas for line in quote.lines if line.available)
    if coupon_code:
        coupon = db.scalar(select(Coupon).where(Coupon.code == coupon_code.strip().upper()))
        err = coupon_problem(coupon, quote.subtotal_pesewas)
        if err:
            quote.coupon_error = err
        else:
            quote.coupon = coupon
            quote.discount_pesewas = coupon_discount(coupon, quote.subtotal_pesewas)
    after_discount = quote.subtotal_pesewas - quote.discount_pesewas
    quote.delivery_fee_pesewas = delivery_fee(after_discount)
    quote.total_pesewas = after_discount + quote.delivery_fee_pesewas
    return quote
