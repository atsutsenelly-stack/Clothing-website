"""Admin API. Every route requires an administrator (see deps.require_admin) and every
change is written to the audit log in the same transaction."""
from fastapi import APIRouter, Depends

from app.api.deps import require_admin
from app.api.v1.admin import catalog, dashboard, marketing, orders, people

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])
for module in (dashboard, catalog, orders, people, marketing):
    router.include_router(module.router)
