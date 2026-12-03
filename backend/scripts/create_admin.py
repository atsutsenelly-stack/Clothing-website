"""Create an administrator account, or promote an existing user to administrator.

Usage:  python scripts/create_admin.py admin@example.com
The password is typed interactively (never passed on the command line or stored in .env).
"""
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

import app.models  # noqa: E402,F401
from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal, utcnow  # noqa: E402
from app.models.user import ROLE_ADMIN, Role, User  # noqa: E402
from app.schemas.auth import validate_password_strength  # noqa: E402
from app.services.audit import audit  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    email = sys.argv[1].strip().lower()
    with SessionLocal() as db:
        role = db.scalar(select(Role).where(Role.name == ROLE_ADMIN))
        user = db.scalar(select(User).where(User.email == email))
        if user:
            user.role_id = role.id
            print(f"Promoted existing user {email} to administrator.")
        else:
            pw = getpass.getpass("New admin password: ")
            if pw != getpass.getpass("Repeat password: "):
                print("Passwords do not match.")
                return 1
            try:
                validate_password_strength(pw)
            except ValueError as e:
                print(e)
                return 1
            user = User(email=email, password_hash=hash_password(pw), first_name="Admin", last_name="NellyShop",
                        role_id=role.id, email_verified_at=utcnow())
            db.add(user)
            print(f"Created administrator {email}.")
        db.flush()
        audit(db, "admin.bootstrap", entity_type="user", entity_id=user.id, note="scripts/create_admin.py")
        db.commit()
    return 0


if __name__ == "__main__":
    sys.exit(main())
