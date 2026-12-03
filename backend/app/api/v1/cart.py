"""Bag and wishlist for signed-in customers, plus a public quote endpoint for guest bags."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import DB, CurrentUser
from app.core.rate_limit import rate_limit
from app.models.catalog import Product, ProductVariant
from app.models.commerce import Cart, CartItem, Wishlist, WishlistItem
from app.models.user import User
from app.schemas.catalog import ProductCard
from app.schemas.commerce import CartItemIn, ItemsIn, QuantityIn, QuoteLineOut, QuoteOut
from app.services.catalog import CARD_LOADERS, rating_stats, to_card
from app.services.pricing import MAX_LINES, MAX_QTY, Quote, price_items

router = APIRouter(tags=["cart"])


def quote_out(q: Quote) -> QuoteOut:
    return QuoteOut(
        lines=[QuoteLineOut.model_validate(line, from_attributes=True) for line in q.lines],
        subtotal_pesewas=q.subtotal_pesewas,
        discount_pesewas=q.discount_pesewas,
        delivery_fee_pesewas=q.delivery_fee_pesewas,
        total_pesewas=q.total_pesewas,
        coupon_code=q.coupon.code if q.coupon else None,
        coupon_error=q.coupon_error,
        problems=q.problems,
        ok=q.ok,
    )


def get_or_create_cart(db: Session, user: User) -> Cart:
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.flush()
    return cart


def cart_items(cart: Cart) -> list[tuple[int, int]]:
    return [(i.variant_id, i.quantity) for i in cart.items]


def _require_variant(db: Session, variant_id: int) -> ProductVariant:
    v = db.get(ProductVariant, variant_id)
    if v is None or not v.is_active or v.product.status != "active":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This item is no longer available.")
    return v


@router.post("/cart/quote", response_model=QuoteOut, dependencies=[Depends(rate_limit("quote", 120, 60))])
def quote(data: ItemsIn, db: DB):
    """Price a guest bag (no sign-in needed). Totals come from the database, never the client."""
    return quote_out(price_items(db, [(i.variant_id, i.quantity) for i in data.items], data.coupon_code))


@router.get("/cart", response_model=QuoteOut)
def get_cart(user: CurrentUser, db: DB, coupon_code: str | None = None):
    cart = get_or_create_cart(db, user)
    db.commit()
    return quote_out(price_items(db, cart_items(cart), coupon_code))


@router.post("/cart/items", response_model=QuoteOut)
def add_item(data: CartItemIn, user: CurrentUser, db: DB):
    _require_variant(db, data.variant_id)
    cart = get_or_create_cart(db, user)
    existing = next((i for i in cart.items if i.variant_id == data.variant_id), None)
    if existing:
        existing.quantity = min(MAX_QTY, existing.quantity + data.quantity)
    else:
        if len(cart.items) >= MAX_LINES:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your bag is full.")
        cart.items.append(CartItem(variant_id=data.variant_id, quantity=data.quantity))
    db.commit()
    return quote_out(price_items(db, cart_items(cart)))


@router.patch("/cart/items/{variant_id}", response_model=QuoteOut)
def set_quantity(variant_id: int, data: QuantityIn, user: CurrentUser, db: DB):
    cart = get_or_create_cart(db, user)
    item = next((i for i in cart.items if i.variant_id == variant_id), None)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Item not in your bag.")
    if data.quantity == 0:
        cart.items.remove(item)
    else:
        item.quantity = data.quantity
    db.commit()
    return quote_out(price_items(db, cart_items(cart)))


@router.delete("/cart/items/{variant_id}", response_model=QuoteOut)
def remove_item(variant_id: int, user: CurrentUser, db: DB):
    cart = get_or_create_cart(db, user)
    cart.items[:] = [i for i in cart.items if i.variant_id != variant_id]
    db.commit()
    return quote_out(price_items(db, cart_items(cart)))


@router.post("/cart/merge", response_model=QuoteOut)
def merge(data: ItemsIn, user: CurrentUser, db: DB):
    """Merge a guest bag into the account bag after sign-in (quantities add up, capped)."""
    cart = get_or_create_cart(db, user)
    by_variant = {i.variant_id: i for i in cart.items}
    valid = set(
        db.scalars(select(ProductVariant.id).where(ProductVariant.id.in_([i.variant_id for i in data.items]))).all()
    )
    for incoming in data.items:
        if incoming.variant_id not in valid:
            continue
        if incoming.variant_id in by_variant:
            row = by_variant[incoming.variant_id]
            row.quantity = min(MAX_QTY, max(row.quantity, incoming.quantity))
        elif len(cart.items) < MAX_LINES:
            row = CartItem(variant_id=incoming.variant_id, quantity=incoming.quantity)
            cart.items.append(row)
            by_variant[incoming.variant_id] = row
    db.commit()
    return quote_out(price_items(db, cart_items(cart)))


# ---------------- wishlist ----------------

def _wishlist(db: Session, user: User) -> Wishlist:
    wl = db.scalar(select(Wishlist).where(Wishlist.user_id == user.id))
    if wl is None:
        wl = Wishlist(user_id=user.id)
        db.add(wl)
        db.flush()
    return wl


def _wishlist_cards(db: Session, wl: Wishlist) -> list[ProductCard]:
    ids = [i.product_id for i in wl.items]
    if not ids:
        return []
    products = {p.id: p for p in db.scalars(select(Product).options(*CARD_LOADERS).where(Product.id.in_(ids)))}
    stats = rating_stats(db, ids)
    return [to_card(products[i], stats) for i in reversed(ids) if i in products and products[i].status == "active"]


@router.get("/wishlist", response_model=list[ProductCard])
def get_wishlist(user: CurrentUser, db: DB):
    wl = _wishlist(db, user)
    db.commit()
    return _wishlist_cards(db, wl)


@router.post("/wishlist/merge", response_model=list[ProductCard])
def merge_wishlist(product_ids: list[int], user: CurrentUser, db: DB):
    wl = _wishlist(db, user)
    have = {i.product_id for i in wl.items}
    valid = set(db.scalars(select(Product.id).where(Product.id.in_(product_ids[:200]), Product.status == "active")))
    for pid in product_ids[:200]:
        if pid in valid and pid not in have and len(wl.items) < 200:
            wl.items.append(WishlistItem(product_id=pid))
            have.add(pid)
    db.commit()
    return _wishlist_cards(db, wl)


@router.post("/wishlist/{product_id}", response_model=list[ProductCard])
def add_wishlist(product_id: int, user: CurrentUser, db: DB):
    p = db.get(Product, product_id)
    if p is None or p.status != "active":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found.")
    wl = _wishlist(db, user)
    if not any(i.product_id == product_id for i in wl.items):
        if len(wl.items) >= 200:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your wishlist is full.")
        wl.items.append(WishlistItem(product_id=product_id))
    db.commit()
    return _wishlist_cards(db, wl)


@router.delete("/wishlist/{product_id}", response_model=list[ProductCard])
def remove_wishlist(product_id: int, user: CurrentUser, db: DB):
    wl = _wishlist(db, user)
    wl.items[:] = [i for i in wl.items if i.product_id != product_id]
    db.commit()
    return _wishlist_cards(db, wl)
