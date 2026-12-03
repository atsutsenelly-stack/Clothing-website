from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select

from app.api.deps import DB, AdminUser
from app.api.v1.admin.common import get_or_404, like, paginate
from app.models.commerce import Order
from app.models.content import AuditLog
from app.models.user import Role, User
from app.schemas.admin import (
    AuditOut,
    AuditPage,
    CustomerPage,
    CustomerRow,
    CustomerUpdate,
)
from app.services.audit import audit
from app.services.sessions import revoke_all_for_user

router = APIRouter()


def _customer_row(db, u: User) -> CustomerRow:
    count, spent = db.execute(
        select(func.count(Order.id), func.coalesce(func.sum(Order.total_pesewas), 0))
        .where(Order.user_id == u.id, Order.payment_status == "paid")
    ).one()
    return CustomerRow(id=u.id, email=u.email, first_name=u.first_name, last_name=u.last_name, phone=u.phone,
                       role=u.role_name, is_active=u.is_active, email_verified=u.email_verified, order_count=count,
                       total_spent_pesewas=spent, created_at=u.created_at, last_login_at=u.last_login_at)


@router.get("/customers", response_model=CustomerPage)
def list_customers(
    db: DB,
    q: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None, pattern="^(customer|admin)$"),
    page: int = Query(default=1, ge=1, le=10_000),
):
    stmt = select(User)
    if q:
        term = like(q)
        stmt = stmt.where(or_(User.email.ilike(term, escape="\\"), User.first_name.ilike(term, escape="\\"),
                              User.last_name.ilike(term, escape="\\"), User.phone.ilike(term, escape="\\")))
    if role:
        stmt = stmt.join(Role).where(Role.name == role)
    rows, total, pages = paginate(db, stmt.order_by(User.created_at.desc(), User.id.desc()), page)
    return CustomerPage(items=[_customer_row(db, u) for u in rows], total=total, page=page, pages=pages)


@router.patch("/customers/{user_id}", response_model=CustomerRow)
def update_customer(user_id: int, data: CustomerUpdate, request: Request, db: DB, admin: AdminUser):
    user = get_or_404(db, User, user_id, "Customer")
    if user.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can't change your own access. Ask another administrator.")
    diff = {}
    if data.is_active is not None and data.is_active != user.is_active:
        diff["is_active"] = [user.is_active, data.is_active]
        user.is_active = data.is_active
        if not data.is_active:
            revoke_all_for_user(db, user.id)  # sign them out everywhere
    if data.role is not None and data.role != user.role_name:
        role = db.scalar(select(Role).where(Role.name == data.role))
        diff["role"] = [user.role_name, data.role]
        user.role_id = role.id
        user.role = role
        revoke_all_for_user(db, user.id)  # new sessions pick up the new role
    if diff:
        audit(db, "user.access_changed", actor_id=admin.id, entity_type="user", entity_id=user.id, request=request, changes=diff)
        db.commit()
    return _customer_row(db, user)


@router.get("/audit", response_model=AuditPage)
def audit_log(
    db: DB,
    action: str | None = Query(default=None, max_length=60, pattern=r"^[a-z_.]+$"),
    page: int = Query(default=1, ge=1, le=10_000),
):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.startswith(action))
    rows, total, pages = paginate(db, stmt.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()), page, size=50)
    emails = dict(db.execute(select(User.id, User.email).where(User.id.in_({r.actor_id for r in rows if r.actor_id}))).all())
    return AuditPage(
        items=[AuditOut(id=r.id, action=r.action, actor_email=emails.get(r.actor_id), entity_type=r.entity_type,
                        entity_id=r.entity_id, changes=r.changes, ip=r.ip, note=r.note, created_at=r.created_at) for r in rows],
        total=total, page=page, pages=pages,
    )
