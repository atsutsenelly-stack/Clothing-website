"""Request/response models for the admin API."""
import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.commerce import OrderOut

SKU_RE = r"^[a-z0-9][a-z0-9-]{1,39}$"
SLUG_RE = r"^[a-z0-9][a-z0-9-]{0,118}$"
PRODUCT_STATUSES = "^(active|draft|archived)$"


def _strip(v):
    return v.strip() if isinstance(v, str) else v


# ---------- dashboard ----------
class SeriesPoint(BaseModel):
    date: str
    revenue_pesewas: int
    orders: int


class TopProduct(BaseModel):
    name: str
    sku: str
    quantity: int
    revenue_pesewas: int


class RecentOrder(BaseModel):
    number: str
    customer: str
    status: str
    total_pesewas: int
    created_at: datetime


class StatsOut(BaseModel):
    days: int
    revenue_pesewas: int
    previous_revenue_pesewas: int
    orders: int
    previous_orders: int
    average_order_pesewas: int
    new_customers: int
    total_customers: int
    awaiting_payment: int
    to_fulfil: int
    low_stock_variants: int
    out_of_stock_variants: int
    pending_reviews: int
    newsletter_subscribers: int
    series: list[SeriesPoint]
    top_products: list[TopProduct]
    status_counts: dict[str, int]
    recent_orders: list[RecentOrder]


# ---------- catalogue ----------
class VariantAdminOut(BaseModel):
    id: int
    sku: str
    size_id: int
    size: str
    colour_id: int | None
    colour: str | None
    stock: int
    is_active: bool


class ImageAdminOut(BaseModel):
    id: int
    url: str
    thumbnail: str | None
    alt: str
    sort_order: int


class ProductAdminRow(BaseModel):
    id: int
    sku: str
    slug: str
    name: str
    category: str
    category_id: int
    price_pesewas: int
    status: str
    is_featured: bool
    is_bestseller: bool
    stock: int
    thumbnail: str | None
    updated_at: datetime


class ProductAdminOut(ProductAdminRow):
    description: str
    compare_at_pesewas: int | None
    images: list[ImageAdminOut]
    variants: list[VariantAdminOut]


class ProductAdminPage(BaseModel):
    items: list[ProductAdminRow]
    total: int
    page: int
    pages: int


class ProductCreate(BaseModel):
    sku: str = Field(pattern=SKU_RE)
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=5000)
    category_id: int
    price_pesewas: int = Field(ge=100, le=100_000_000)
    compare_at_pesewas: int | None = Field(default=None, ge=100, le=100_000_000)
    status: str = Field(default="draft", pattern=PRODUCT_STATUSES)
    is_featured: bool = False
    is_bestseller: bool = False
    size_ids: list[int] = Field(default_factory=list, max_length=20)
    initial_stock: int = Field(default=0, ge=0, le=100_000)

    strip_text = field_validator("sku", "name", "description", mode="before")(_strip)

    @field_validator("sku", mode="before")
    @classmethod
    def _lower(cls, v):
        return v.strip().lower() if isinstance(v, str) else v

    @model_validator(mode="after")
    def _compare(self):
        if self.compare_at_pesewas is not None and self.compare_at_pesewas <= self.price_pesewas:
            raise ValueError("The 'was' price must be higher than the selling price.")
        return self


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    slug: str | None = Field(default=None, pattern=SLUG_RE)
    description: str | None = Field(default=None, max_length=5000)
    category_id: int | None = None
    price_pesewas: int | None = Field(default=None, ge=100, le=100_000_000)
    compare_at_pesewas: int | None = Field(default=None, ge=0, le=100_000_000)  # 0 clears it
    status: str | None = Field(default=None, pattern=PRODUCT_STATUSES)
    is_featured: bool | None = None
    is_bestseller: bool | None = None

    strip_text = field_validator("name", "description", mode="before")(_strip)


class VariantCreate(BaseModel):
    size_id: int
    colour_id: int | None = None
    stock: int = Field(default=0, ge=0, le=100_000)


class VariantUpdate(BaseModel):
    stock: int | None = Field(default=None, ge=0, le=100_000)
    is_active: bool | None = None


class ImageUpdate(BaseModel):
    alt: str | None = Field(default=None, max_length=200)
    sort_order: int | None = Field(default=None, ge=-1000, le=1000)


class CategoryAdminOut(BaseModel):
    id: int
    slug: str
    name: str
    parent_id: int | None
    sort_order: int
    is_active: bool
    product_count: int


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    slug: str | None = Field(default=None, pattern=r"^[a-z0-9][a-z0-9-]{0,79}$")
    parent_id: int | None = None
    sort_order: int = Field(default=0, ge=0, le=1000)
    is_active: bool = True

    strip_text = field_validator("name", mode="before")(_strip)


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    parent_id: int | None = None
    sort_order: int | None = Field(default=None, ge=0, le=1000)
    is_active: bool | None = None


class SizeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    label: str
    group: str
    sort_order: int


class SizeIn(BaseModel):
    code: str = Field(min_length=1, max_length=16, pattern=r"^[A-Za-z0-9-]+$")
    label: str = Field(min_length=1, max_length=40)
    group: str = Field(default="adult", pattern="^(adult|kids)$")
    sort_order: int = Field(default=0, ge=0, le=1000)


class SizeUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=40)
    group: str | None = Field(default=None, pattern="^(adult|kids)$")
    sort_order: int | None = Field(default=None, ge=0, le=1000)


class ColourOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    hex: str | None


class ColourIn(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    hex: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")

    strip_text = field_validator("name", mode="before")(_strip)


# ---------- orders / payments / customers ----------
class AdminOrderRow(BaseModel):
    number: str
    customer: str
    email: str
    status: str
    payment_status: str
    total_pesewas: int
    item_count: int
    created_at: datetime


class AdminOrderPage(BaseModel):
    items: list[AdminOrderRow]
    total: int
    page: int
    pages: int


class PaymentAdminOut(BaseModel):
    id: int
    order_number: str
    reference: str
    amount_pesewas: int
    currency: str
    status: str
    channel: str | None
    gateway_response: str | None
    paid_at: datetime | None
    created_at: datetime


class PaymentAdminPage(BaseModel):
    items: list[PaymentAdminOut]
    total: int
    page: int
    pages: int


class AdminOrderOut(OrderOut):
    customer_id: int
    customer_name: str
    coupon_code: str | None
    stock_committed: bool
    allowed_transitions: list[str]
    payments: list[PaymentAdminOut]


class StatusChangeIn(BaseModel):
    status: str = Field(pattern="^(processing|shipped|delivered|cancelled|refunded)$")
    note: str | None = Field(default=None, max_length=500)
    tracking_number: str | None = Field(default=None, max_length=80)
    notify_customer: bool = True

    strip_text = field_validator("note", "tracking_number", mode="before")(_strip)


class CustomerRow(BaseModel):
    id: int
    email: str
    first_name: str
    last_name: str
    phone: str | None
    role: str
    is_active: bool
    email_verified: bool
    order_count: int
    total_spent_pesewas: int
    created_at: datetime
    last_login_at: datetime | None


class CustomerPage(BaseModel):
    items: list[CustomerRow]
    total: int
    page: int
    pages: int


class CustomerUpdate(BaseModel):
    is_active: bool | None = None
    role: str | None = Field(default=None, pattern="^(customer|admin)$")


# ---------- marketing ----------
class CouponOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    kind: str
    value: int
    min_subtotal_pesewas: int
    max_uses: int | None
    used_count: int
    starts_at: datetime | None
    ends_at: datetime | None
    is_active: bool


class CouponIn(BaseModel):
    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    kind: str = Field(pattern="^(percent|fixed)$")
    value: int = Field(ge=1, le=100_000_000)  # percent (1-90) or pesewas
    min_subtotal_pesewas: int = Field(default=0, ge=0, le=100_000_000)
    max_uses: int | None = Field(default=None, ge=1, le=1_000_000)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True

    @field_validator("code", mode="before")
    @classmethod
    def _upper(cls, v):
        return v.strip().upper() if isinstance(v, str) else v

    @model_validator(mode="after")
    def _check(self):
        if self.kind == "percent" and self.value > 90:
            raise ValueError("A percentage discount can be at most 90%.")
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("The end date must be after the start date.")
        return self


class CouponUpdate(BaseModel):
    value: int | None = Field(default=None, ge=1, le=100_000_000)
    min_subtotal_pesewas: int | None = Field(default=None, ge=0, le=100_000_000)
    max_uses: int | None = Field(default=None, ge=1, le=1_000_000)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool | None = None


class PromotionAdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    subtitle: str
    image_url: str | None
    link_url: str
    cta_label: str
    placement: str
    starts_at: datetime | None
    ends_at: datetime | None
    is_active: bool
    sort_order: int


def _safe_link(v: str | None) -> str | None:
    # Internal paths only — stops promotions being used to send shoppers to other sites.
    if v is None:
        return v
    v = v.strip()
    if not re.fullmatch(r"/[A-Za-z0-9/_\-?=&%.#]*", v) or v.startswith("//"):
        raise ValueError("Links must be a page on this site, starting with '/' (e.g. /shop/women).")
    return v


class PromotionIn(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    subtitle: str = Field(default="", max_length=255)
    link_url: str = Field(default="/shop", max_length=300)
    cta_label: str = Field(default="Shop now", min_length=2, max_length=40)
    placement: str = Field(default="home_banner", pattern="^(home_hero|home_banner|announcement)$")
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True
    sort_order: int = Field(default=0, ge=0, le=1000)

    check_link = field_validator("link_url")(_safe_link)


class PromotionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    subtitle: str | None = Field(default=None, max_length=255)
    link_url: str | None = Field(default=None, max_length=300)
    cta_label: str | None = Field(default=None, min_length=2, max_length=40)
    placement: str | None = Field(default=None, pattern="^(home_hero|home_banner|announcement)$")
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=1000)

    check_link = field_validator("link_url")(_safe_link)


class ReviewAdminOut(BaseModel):
    id: int
    rating: int
    title: str
    body: str
    status: str
    verified_purchase: bool
    author_name: str
    author_email: str
    product_name: str
    product_slug: str
    created_at: datetime


class ReviewAdminPage(BaseModel):
    items: list[ReviewAdminOut]
    total: int
    page: int
    pages: int


class ReviewModerateIn(BaseModel):
    status: str = Field(pattern="^(approved|rejected|pending)$")


class SubscriberOut(BaseModel):
    email: str
    created_at: datetime


class SubscriberPage(BaseModel):
    items: list[SubscriberOut]
    total: int
    page: int
    pages: int


class AuditOut(BaseModel):
    id: int
    action: str
    actor_email: str | None
    entity_type: str | None
    entity_id: str | None
    changes: dict | None
    ip: str | None
    note: str | None
    created_at: datetime


class AuditPage(BaseModel):
    items: list[AuditOut]
    total: int
    page: int
    pages: int
