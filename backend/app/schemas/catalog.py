from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_serializer

from app.core.config import get_settings

LOW_STOCK_THRESHOLD = 3


def absolute_media(url: str | None) -> str | None:
    if url and url.startswith("/media/"):
        return get_settings().public_api_url.rstrip("/") + url
    return url


def thumb_url(url: str | None) -> str | None:
    if url and url.endswith(".webp") and "/media/products/" in url:
        return url[: -len(".webp")] + "-thumb.webp"
    return url


class CategoryRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    slug: str
    name: str


class CategoryOut(CategoryRef):
    id: int
    parent_slug: str | None = None
    # Active products in this category; a department also counts its sub-categories. The website
    # leaves empty sections (e.g. a new department) out of its menu.
    product_count: int = 0
    children: list["CategoryOut"] = []


class ImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    url: str
    alt: str

    @field_serializer("url")
    def _abs(self, v):
        return absolute_media(v)


class VariantOut(BaseModel):
    variant_id: int
    size: str
    size_label: str
    colour: str | None
    available: bool
    low_stock: bool


class ProductCard(BaseModel):
    id: int
    sku: str
    slug: str
    name: str
    price_pesewas: int
    compare_at_pesewas: int | None
    category: CategoryRef
    department: CategoryRef | None
    image: str | None
    thumbnail: str | None
    in_stock: bool
    is_featured: bool
    is_bestseller: bool
    rating_average: float | None = None
    rating_count: int = 0
    created_at: datetime


class ProductDetail(ProductCard):
    description: str
    images: list[ImageOut]
    variants: list[VariantOut]


class ProductPage(BaseModel):
    items: list[ProductCard]
    total: int
    page: int
    page_size: int
    pages: int


class PriceRange(BaseModel):
    min_pesewas: int
    max_pesewas: int


class PromotionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    subtitle: str
    image_url: str | None
    link_url: str
    cta_label: str
    placement: str

    @field_serializer("image_url")
    def _abs(self, v):
        return absolute_media(v)


class ProductQuery(BaseModel):
    q: str | None = Field(default=None, max_length=80)
    category: str | None = Field(default=None, max_length=80)
    min_price: float | None = Field(default=None, ge=0)
    max_price: float | None = Field(default=None, ge=0)
    size: str | None = Field(default=None, max_length=16)
    featured: bool | None = None
    bestseller: bool | None = None
    in_stock: bool | None = None
    sort: str = Field(default="newest", pattern="^(newest|price_asc|price_desc|popular|name)$")
    page: int = Field(default=1, ge=1, le=1000)
    page_size: int = Field(default=12, ge=1, le=48)
