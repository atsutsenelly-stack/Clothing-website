from math import ceil

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

PAGE_SIZE = 25


def paginate(db: Session, stmt, page: int, size: int = PAGE_SIZE):
    """Run a select with offset/limit. Returns (rows, total, pages)."""
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.scalars(stmt.offset((page - 1) * size).limit(size)).all()
    return rows, total, max(1, ceil(total / size))


def get_or_404(db: Session, model, ident, label: str):
    obj = db.get(model, ident)
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{label} not found.")
    return obj


def like(term: str) -> str:
    """Escape LIKE wildcards in user input."""
    return "%" + term.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_") + "%"


def changed(obj, data: dict) -> dict:
    """Apply a partial update and return {field: [old, new]} for the audit log."""
    diff = {}
    for key, value in data.items():
        old = getattr(obj, key)
        if old != value:
            diff[key] = [old if not hasattr(old, "isoformat") else old.isoformat(),
                         value if not hasattr(value, "isoformat") else value.isoformat()]
            setattr(obj, key, value)
    return diff
