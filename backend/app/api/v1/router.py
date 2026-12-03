from fastapi import APIRouter

from app.api.v1 import account, auth, catalog, newsletter

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(account.router)
api_router.include_router(catalog.router)
api_router.include_router(newsletter.router)
