from fastapi import APIRouter

from app.api.v1 import (
    account,
    admin,
    auth,
    cart,
    catalog,
    checkout,
    newsletter,
    reviews,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(account.router)
api_router.include_router(catalog.router)
api_router.include_router(newsletter.router)
api_router.include_router(cart.router)
api_router.include_router(checkout.router)
api_router.include_router(reviews.router)
api_router.include_router(admin.router)
