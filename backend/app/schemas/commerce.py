from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.auth import AddressIn


class CartItemIn(BaseModel):
    variant_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=20)


class QuantityIn(BaseModel):
    quantity: int = Field(ge=0, le=20)


class ItemsIn(BaseModel):
    items: list[CartItemIn] = Field(default_factory=list, max_length=50)
    coupon_code: str | None = Field(default=None, max_length=40)


class QuoteLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    variant_id: int
    product_slug: str
    name: str
    size: str
    colour: str | None
    image: str | None
    unit_price_pesewas: int
    quantity: int
    line_total_pesewas: int
    available: bool
    stock_ok: bool
    problem: str | None


class QuoteOut(BaseModel):
    lines: list[QuoteLineOut]
    subtotal_pesewas: int
    discount_pesewas: int
    delivery_fee_pesewas: int
    total_pesewas: int
    coupon_code: str | None
    coupon_error: str | None
    problems: list[str]
    ok: bool


class CheckoutSummaryOut(QuoteOut):
    # Whether paying needs a confirmed email address (REQUIRE_VERIFIED_EMAIL_FOR_CHECKOUT), so the
    # website and app don't block a customer the server would accept.
    email_verification_required: bool


class CheckoutIn(BaseModel):
    address_id: int | None = None
    address: AddressIn | None = None
    save_address: bool = False
    coupon_code: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=500)
    client: str = Field(default="web", pattern="^(web|mobile)$")

    @field_validator("notes")
    @classmethod
    def _notes(cls, v):
        return v.strip() or None if v else None


class CheckoutOut(BaseModel):
    order_number: str
    reference: str
    authorization_url: str
    total_pesewas: int


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    product_name: str
    product_sku: str
    size_label: str
    colour_name: str | None
    image_url: str | None
    unit_price_pesewas: int
    quantity: int
    line_total_pesewas: int


class HistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    status: str
    note: str | None
    created_at: datetime


class OrderSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    number: str
    status: str
    payment_status: str
    total_pesewas: int
    item_count: int
    created_at: datetime


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    number: str
    status: str
    payment_status: str
    currency: str
    subtotal_pesewas: int
    discount_pesewas: int
    delivery_fee_pesewas: int
    total_pesewas: int
    email: str
    ship_full_name: str
    ship_phone: str
    ship_line1: str
    ship_line2: str | None
    ship_city: str
    ship_region: str
    ship_digital_address: str | None
    tracking_number: str | None
    notes: str | None = None
    created_at: datetime
    items: list[OrderItemOut]
    history: list[HistoryOut]


class OrderPage(BaseModel):
    items: list[OrderSummaryOut]
    total: int
    page: int
    pages: int


class PaymentStatusOut(BaseModel):
    order_number: str
    order_status: str
    payment_status: str
    payment: str  # success | failed | abandoned | pending
    message: str


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: str = Field(default="", max_length=120)
    body: str = Field(default="", max_length=2000)

    @field_validator("title", "body")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


class ReviewOut(BaseModel):
    id: int
    rating: int
    title: str
    body: str
    author: str
    verified_purchase: bool
    created_at: datetime
    product_name: str | None = None
    product_slug: str | None = None


class ReviewPage(BaseModel):
    items: list[ReviewOut]
    average: float | None
    count: int
    distribution: dict[int, int]
