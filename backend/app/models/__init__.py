"""Import every model so Base.metadata is complete (used by Alembic and tests)."""
from app.models.catalog import (  # noqa: F401
    Category,
    Colour,
    Product,
    ProductImage,
    ProductVariant,
    Size,
)
from app.models.commerce import (  # noqa: F401
    Cart,
    CartItem,
    Coupon,
    Order,
    OrderItem,
    OrderStatusHistory,
    Payment,
    PaymentEvent,
    Wishlist,
    WishlistItem,
)
from app.models.content import AuditLog, NewsletterSubscriber, Promotion, Review  # noqa: F401
from app.models.user import Address, RefreshToken, Role, User, UserToken  # noqa: F401
