from fastapi import Request
from sqlalchemy.orm import Session

from app.core.rate_limit import client_ip
from app.models.content import AuditLog


def audit(
    db: Session,
    action: str,
    *,
    actor_id: int | None = None,
    entity_type: str | None = None,
    entity_id: object = None,
    changes: dict | None = None,
    request: Request | None = None,
    note: str | None = None,
) -> None:
    """Record a sensitive action. Added to the caller's transaction (committed with it)."""
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=None if entity_id is None else str(entity_id),
            changes=changes,
            ip=client_ip(request) if request else None,
            note=note,
        )
    )
