from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select, update

from app.api.deps import DB, CurrentUser
from app.core.rate_limit import enforce
from app.core.security import hash_password, verify_password
from app.models.user import Address
from app.schemas.auth import (
    AddressIn,
    AddressOut,
    ChangePasswordIn,
    MessageOut,
    UpdateProfileIn,
    UserOut,
)
from app.services import email as mail
from app.services.audit import audit
from app.services.sessions import clear_auth_cookies, revoke_all_for_user

router = APIRouter(prefix="/me", tags=["account"])
MAX_ADDRESSES = 10


@router.get("", response_model=UserOut)
def me(user: CurrentUser):
    return user


@router.patch("", response_model=UserOut)
def update_me(data: UpdateProfileIn, user: CurrentUser, db: DB):
    for field, value in data.model_dump(exclude_unset=True).items():
        if field in {"first_name", "last_name"} and value is None:
            continue
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


@router.post("/change-password", response_model=MessageOut)
def change_password(data: ChangePasswordIn, request: Request, response: Response, user: CurrentUser, db: DB):
    enforce(f"change-pw:{user.id}", 5, 900)
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your current password is incorrect.")
    user.password_hash = hash_password(data.new_password)
    revoke_all_for_user(db, user.id)  # sign out every other device
    audit(db, "user.password_changed", actor_id=user.id, entity_type="user", entity_id=user.id, request=request)
    db.commit()
    clear_auth_cookies(response)
    mail.send_password_changed_email(user.email, user.first_name)
    return MessageOut(message="Password changed. Please sign in again.")


# ---------- addresses (always scoped to the signed-in user: no IDOR) ----------

def _own_address(db, user, address_id: int) -> Address:
    addr = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if addr is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Address not found.")
    return addr


def _clear_default(db, user_id: int) -> None:
    db.execute(update(Address).where(Address.user_id == user_id).values(is_default=False))


@router.get("/addresses", response_model=list[AddressOut])
def list_addresses(user: CurrentUser, db: DB):
    return db.scalars(
        select(Address).where(Address.user_id == user.id).order_by(Address.is_default.desc(), Address.id)
    ).all()


@router.post("/addresses", response_model=AddressOut, status_code=201)
def create_address(data: AddressIn, user: CurrentUser, db: DB):
    count = len(db.scalars(select(Address.id).where(Address.user_id == user.id)).all())
    if count >= MAX_ADDRESSES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"You can save up to {MAX_ADDRESSES} addresses.")
    if data.is_default or count == 0:
        _clear_default(db, user.id)
    addr = Address(user_id=user.id, **data.model_dump())
    if count == 0:
        addr.is_default = True
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return addr


@router.patch("/addresses/{address_id}", response_model=AddressOut)
def update_address(address_id: int, data: AddressIn, user: CurrentUser, db: DB):
    addr = _own_address(db, user, address_id)
    if data.is_default:
        _clear_default(db, user.id)
    for k, v in data.model_dump().items():
        setattr(addr, k, v)
    db.commit()
    db.refresh(addr)
    return addr


@router.delete("/addresses/{address_id}", status_code=204)
def delete_address(address_id: int, user: CurrentUser, db: DB):
    addr = _own_address(db, user, address_id)
    db.delete(addr)
    db.commit()
    return Response(status_code=204)
