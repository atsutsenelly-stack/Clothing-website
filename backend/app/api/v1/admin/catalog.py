import re
from typing import Annotated

from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.api.deps import DB, AdminUser
from app.api.v1.admin.common import changed, get_or_404, like, paginate
from app.core.config import get_settings
from app.models.catalog import (
    Category,
    Colour,
    Product,
    ProductImage,
    ProductVariant,
    Size,
)
from app.models.commerce import OrderItem
from app.schemas.admin import (
    CategoryAdminOut,
    CategoryIn,
    CategoryUpdate,
    ColourIn,
    ColourOut,
    ImageAdminOut,
    ImageUpdate,
    ProductAdminOut,
    ProductAdminPage,
    ProductAdminRow,
    ProductCreate,
    ProductUpdate,
    SizeIn,
    SizeOut,
    SizeUpdate,
    VariantAdminOut,
    VariantCreate,
    VariantUpdate,
)
from app.schemas.catalog import absolute_media, thumb_url
from app.services.audit import audit
from app.services.images import ImageRejected, delete_image, save_image

router = APIRouter()


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _conflict(message: str):
    return HTTPException(status.HTTP_409_CONFLICT, message)


# ---------------------------------------------------------------- products
def _row(p: Product) -> ProductAdminRow:
    first = p.images[0].url if p.images else None
    return ProductAdminRow(
        id=p.id, sku=p.sku, slug=p.slug, name=p.name, category=p.category.name, category_id=p.category_id,
        price_pesewas=p.price_pesewas, status=p.status, is_featured=p.is_featured, is_bestseller=p.is_bestseller,
        stock=sum(v.stock for v in p.variants if v.is_active), thumbnail=absolute_media(thumb_url(first)),
        updated_at=p.updated_at,
    )


def _detail(p: Product) -> ProductAdminOut:
    return ProductAdminOut(
        **_row(p).model_dump(),
        description=p.description,
        compare_at_pesewas=p.compare_at_pesewas,
        images=[ImageAdminOut(id=i.id, url=absolute_media(i.url), thumbnail=absolute_media(thumb_url(i.url)), alt=i.alt,
                              sort_order=i.sort_order) for i in p.images],
        variants=[VariantAdminOut(id=v.id, sku=v.sku, size_id=v.size_id, size=v.size.label, colour_id=v.colour_id,
                                  colour=v.colour.name if v.colour else None, stock=v.stock, is_active=v.is_active)
                  for v in sorted(p.variants, key=lambda v: (v.size.sort_order, v.colour_id or 0))],
    )


def _product(db, product_id: int) -> Product:
    p = db.scalar(select(Product).options(selectinload(Product.images), selectinload(Product.variants))
                  .where(Product.id == product_id).execution_options(populate_existing=True))
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found.")
    return p


@router.get("/products", response_model=ProductAdminPage)
def list_products(
    db: DB,
    q: str | None = Query(default=None, max_length=100),
    status_: str | None = Query(default=None, alias="status", pattern="^(active|draft|archived)$"),
    category_id: int | None = None,
    stock: str | None = Query(default=None, pattern="^(low|out)$"),
    page: int = Query(default=1, ge=1, le=1000),
):
    stmt = select(Product).options(selectinload(Product.images), selectinload(Product.variants))
    if q:
        stmt = stmt.where(or_(Product.name.ilike(like(q), escape="\\"), Product.sku.ilike(like(q), escape="\\")))
    if status_:
        stmt = stmt.where(Product.status == status_)
    if category_id:
        child_ids = select(Category.id).where(Category.parent_id == category_id)
        stmt = stmt.where(or_(Product.category_id == category_id, Product.category_id.in_(child_ids)))
    if stock:
        totals = (select(ProductVariant.product_id, func.sum(ProductVariant.stock).label("s"))
                  .where(ProductVariant.is_active).group_by(ProductVariant.product_id).subquery())
        stmt = stmt.join(totals, totals.c.product_id == Product.id)
        stmt = stmt.where(totals.c.s <= 0) if stock == "out" else stmt.where(totals.c.s > 0, totals.c.s <= 5)
    rows, total, pages = paginate(db, stmt.order_by(Product.updated_at.desc(), Product.id.desc()), page)
    return ProductAdminPage(items=[_row(p) for p in rows], total=total, page=page, pages=pages)


@router.get("/products/{product_id}", response_model=ProductAdminOut)
def get_product(product_id: int, db: DB):
    return _detail(_product(db, product_id))


@router.post("/products", response_model=ProductAdminOut, status_code=201)
def create_product(data: ProductCreate, request: Request, db: DB, admin: AdminUser):
    get_or_404(db, Category, data.category_id, "Category")
    if db.scalar(select(Product.id).where(Product.sku == data.sku)):
        raise _conflict("A product with this SKU already exists.")
    sizes = db.scalars(select(Size).where(Size.id.in_(data.size_ids))).all() if data.size_ids else []
    if len(sizes) != len(set(data.size_ids)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown size selected.")
    p = Product(
        sku=data.sku, slug=f"{slugify(data.name)}-{data.sku}"[:120], name=data.name, description=data.description,
        category_id=data.category_id, price_pesewas=data.price_pesewas, compare_at_pesewas=data.compare_at_pesewas,
        status=data.status, is_featured=data.is_featured, is_bestseller=data.is_bestseller,
    )
    p.variants = [ProductVariant(size_id=s.id, sku=f"{data.sku}-{s.code}", stock=data.initial_stock) for s in sizes]
    db.add(p)
    db.flush()
    audit(db, "product.created", actor_id=admin.id, entity_type="product", entity_id=p.sku, request=request,
          changes=data.model_dump(exclude={"description"}))
    db.commit()
    return _detail(_product(db, p.id))


@router.patch("/products/{product_id}", response_model=ProductAdminOut)
def update_product(product_id: int, data: ProductUpdate, request: Request, db: DB, admin: AdminUser):
    p = _product(db, product_id)
    values = data.model_dump(exclude_unset=True)
    if "category_id" in values:
        get_or_404(db, Category, values["category_id"], "Category")
    if values.get("compare_at_pesewas") == 0:
        values["compare_at_pesewas"] = None
    price = values.get("price_pesewas", p.price_pesewas)
    compare = values.get("compare_at_pesewas", p.compare_at_pesewas)
    if compare is not None and compare <= price:
        raise HTTPException(422, "The 'was' price must be higher than the selling price.")
    if "slug" in values and db.scalar(select(Product.id).where(Product.slug == values["slug"], Product.id != p.id)):
        raise _conflict("Another product already uses this web address.")
    diff = changed(p, values)
    if diff:
        audit(db, "product.updated", actor_id=admin.id, entity_type="product", entity_id=p.sku, request=request,
              changes={k: v for k, v in diff.items() if k != "description"} | ({"description": "changed"} if "description" in diff else {}))
        db.commit()
    return _detail(_product(db, p.id))


@router.delete("/products/{product_id}", response_model=ProductAdminOut)
def archive_product(product_id: int, request: Request, db: DB, admin: AdminUser):
    """Products are archived, never deleted: past orders keep pointing at them."""
    p = _product(db, product_id)
    if p.status != "archived":
        audit(db, "product.archived", actor_id=admin.id, entity_type="product", entity_id=p.sku, request=request,
              changes={"status": [p.status, "archived"]})
        p.status = "archived"
        db.commit()
    return _detail(_product(db, p.id))


# ---------------------------------------------------------------- variants & stock
@router.post("/products/{product_id}/variants", response_model=ProductAdminOut, status_code=201)
def add_variant(product_id: int, data: VariantCreate, request: Request, db: DB, admin: AdminUser):
    p = _product(db, product_id)
    size = get_or_404(db, Size, data.size_id, "Size")
    colour = get_or_404(db, Colour, data.colour_id, "Colour") if data.colour_id else None
    if any(v.size_id == size.id and v.colour_id == data.colour_id for v in p.variants):
        raise _conflict("This size/colour already exists for the product.")
    sku = f"{p.sku}-{size.code}" + (f"-{slugify(colour.name)}" if colour else "")
    db.add(ProductVariant(product_id=p.id, size_id=size.id, colour_id=data.colour_id, sku=sku[:60], stock=data.stock))
    audit(db, "variant.created", actor_id=admin.id, entity_type="variant", entity_id=sku, request=request,
          changes={"stock": data.stock})
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("A variant with this SKU already exists.") from None
    return _detail(_product(db, p.id))


@router.patch("/variants/{variant_id}", response_model=VariantAdminOut)
def update_variant(variant_id: int, data: VariantUpdate, request: Request, db: DB, admin: AdminUser):
    v = db.scalar(select(ProductVariant).where(ProductVariant.id == variant_id).with_for_update(of=ProductVariant))
    if v is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Variant not found.")
    diff = changed(v, data.model_dump(exclude_unset=True))
    if diff:
        audit(db, "stock.adjusted" if "stock" in diff else "variant.updated", actor_id=admin.id, entity_type="variant",
              entity_id=v.sku, request=request, changes=diff)
        db.commit()
    return VariantAdminOut(id=v.id, sku=v.sku, size_id=v.size_id, size=v.size.label, colour_id=v.colour_id,
                           colour=v.colour.name if v.colour else None, stock=v.stock, is_active=v.is_active)


# ---------------------------------------------------------------- images
@router.post("/products/{product_id}/images", response_model=ProductAdminOut, status_code=201)
def upload_image(product_id: int, request: Request, db: DB, admin: AdminUser,
                 file: Annotated[UploadFile, File()], alt: Annotated[str, Form(max_length=200)] = ""):
    p = _product(db, product_id)
    if len(p.images) >= 12:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A product can have at most 12 images.")
    data = file.file.read(get_settings().max_upload_bytes + 1)
    try:
        url = save_image(data, "products", p.sku)
    except ImageRejected as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from None
    order = max((i.sort_order for i in p.images), default=-1) + 1
    db.add(ProductImage(product_id=p.id, url=url, alt=(alt.strip() or p.name)[:200], sort_order=order))
    audit(db, "product.image_added", actor_id=admin.id, entity_type="product", entity_id=p.sku, request=request,
          changes={"url": url})
    db.commit()
    return _detail(_product(db, p.id))


@router.patch("/products/{product_id}/images/{image_id}", response_model=ProductAdminOut)
def update_image(product_id: int, image_id: int, data: ImageUpdate, db: DB, admin: AdminUser):
    img = db.scalar(select(ProductImage).where(ProductImage.id == image_id, ProductImage.product_id == product_id))
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found.")
    if changed(img, data.model_dump(exclude_unset=True)):
        db.commit()
    return _detail(_product(db, product_id))


@router.delete("/products/{product_id}/images/{image_id}", response_model=ProductAdminOut)
def delete_product_image(product_id: int, image_id: int, request: Request, db: DB, admin: AdminUser):
    img = db.scalar(select(ProductImage).where(ProductImage.id == image_id, ProductImage.product_id == product_id))
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found.")
    url = img.url
    db.delete(img)
    audit(db, "product.image_removed", actor_id=admin.id, entity_type="product", entity_id=product_id, request=request,
          changes={"url": url})
    db.commit()
    # Keep the file if anything else (another image row, or a past order) still shows it.
    still_used = db.scalar(select(func.count()).select_from(ProductImage).where(ProductImage.url == url)) or \
        db.scalar(select(func.count()).select_from(OrderItem).where(OrderItem.image_url.in_([url, thumb_url(url)])))
    if not still_used:
        delete_image(url)
    return _detail(_product(db, product_id))


# ---------------------------------------------------------------- categories
def _category_out(db, c: Category) -> CategoryAdminOut:
    n = db.scalar(select(func.count(Product.id)).where(Product.category_id == c.id)) or 0
    return CategoryAdminOut(id=c.id, slug=c.slug, name=c.name, parent_id=c.parent_id, sort_order=c.sort_order,
                            is_active=c.is_active, product_count=n)


@router.get("/categories", response_model=list[CategoryAdminOut])
def list_categories(db: DB):
    return [_category_out(db, c) for c in db.scalars(select(Category).order_by(Category.parent_id.is_not(None), Category.sort_order, Category.name))]


def _check_parent(db, parent_id: int | None, self_id: int | None = None):
    if parent_id is None:
        return
    parent = get_or_404(db, Category, parent_id, "Parent category")
    if parent.parent_id is not None or parent.id == self_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categories can only be nested one level deep (department → category).")


@router.post("/categories", response_model=CategoryAdminOut, status_code=201)
def create_category(data: CategoryIn, request: Request, db: DB, admin: AdminUser):
    _check_parent(db, data.parent_id)
    slug = data.slug or slugify(data.name)
    if db.scalar(select(Category.id).where(Category.slug == slug)):
        raise _conflict("A category with this web address already exists.")
    c = Category(slug=slug, name=data.name, parent_id=data.parent_id, sort_order=data.sort_order, is_active=data.is_active)
    db.add(c)
    db.flush()
    audit(db, "category.created", actor_id=admin.id, entity_type="category", entity_id=slug, request=request)
    db.commit()
    return _category_out(db, c)


@router.patch("/categories/{category_id}", response_model=CategoryAdminOut)
def update_category(category_id: int, data: CategoryUpdate, request: Request, db: DB, admin: AdminUser):
    c = get_or_404(db, Category, category_id, "Category")
    values = data.model_dump(exclude_unset=True)
    if "parent_id" in values:
        _check_parent(db, values["parent_id"], c.id)
        if values["parent_id"] is not None and c.children:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "A department with sub-categories can't be moved under another.")
    diff = changed(c, values)
    if diff:
        audit(db, "category.updated", actor_id=admin.id, entity_type="category", entity_id=c.slug, request=request, changes=diff)
        db.commit()
    return _category_out(db, c)


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, request: Request, db: DB, admin: AdminUser):
    c = get_or_404(db, Category, category_id, "Category")
    if c.children or db.scalar(select(Product.id).where(Product.category_id == c.id).limit(1)):
        raise _conflict("This category still has products or sub-categories. Move them first, or hide the category instead.")
    audit(db, "category.deleted", actor_id=admin.id, entity_type="category", entity_id=c.slug, request=request)
    db.delete(c)
    db.commit()


# ---------------------------------------------------------------- sizes & colours
@router.get("/sizes", response_model=list[SizeOut])
def list_sizes(db: DB):
    return db.scalars(select(Size).order_by(Size.group, Size.sort_order)).all()


@router.post("/sizes", response_model=SizeOut, status_code=201)
def create_size(data: SizeIn, request: Request, db: DB, admin: AdminUser):
    if db.scalar(select(Size.id).where(Size.code == data.code)):
        raise _conflict("This size code already exists.")
    s = Size(**data.model_dump())
    db.add(s)
    audit(db, "size.created", actor_id=admin.id, entity_type="size", entity_id=data.code, request=request)
    db.commit()
    return s


@router.patch("/sizes/{size_id}", response_model=SizeOut)
def update_size(size_id: int, data: SizeUpdate, request: Request, db: DB, admin: AdminUser):
    s = get_or_404(db, Size, size_id, "Size")
    diff = changed(s, data.model_dump(exclude_unset=True))
    if diff:
        audit(db, "size.updated", actor_id=admin.id, entity_type="size", entity_id=s.code, request=request, changes=diff)
        db.commit()
    return s


@router.delete("/sizes/{size_id}", status_code=204)
def delete_size(size_id: int, request: Request, db: DB, admin: AdminUser):
    s = get_or_404(db, Size, size_id, "Size")
    if db.scalar(select(ProductVariant.id).where(ProductVariant.size_id == s.id).limit(1)):
        raise _conflict("Products use this size. Remove those variants first.")
    audit(db, "size.deleted", actor_id=admin.id, entity_type="size", entity_id=s.code, request=request)
    db.delete(s)
    db.commit()


@router.get("/colours", response_model=list[ColourOut])
def list_colours(db: DB):
    return db.scalars(select(Colour).order_by(Colour.name)).all()


@router.post("/colours", response_model=ColourOut, status_code=201)
def create_colour(data: ColourIn, request: Request, db: DB, admin: AdminUser):
    if db.scalar(select(Colour.id).where(func.lower(Colour.name) == data.name.lower())):
        raise _conflict("This colour already exists.")
    c = Colour(name=data.name, hex=data.hex)
    db.add(c)
    audit(db, "colour.created", actor_id=admin.id, entity_type="colour", entity_id=data.name, request=request)
    db.commit()
    return c


@router.delete("/colours/{colour_id}", status_code=204)
def delete_colour(colour_id: int, request: Request, db: DB, admin: AdminUser):
    c = get_or_404(db, Colour, colour_id, "Colour")
    if db.scalar(select(ProductVariant.id).where(ProductVariant.colour_id == c.id).limit(1)):
        raise _conflict("Products use this colour.")
    audit(db, "colour.deleted", actor_id=admin.id, entity_type="colour", entity_id=c.name, request=request)
    db.delete(c)
    db.commit()

