"""Test fixtures.

By default the suite runs against a throw-away SQLite file for speed. Set
TEST_DATABASE_URL to a PostgreSQL URL to run the identical suite against Postgres.
"""
import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="nellora-test-")
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_tmp}/test.sqlite3"
os.environ["EMAIL_BACKEND"] = "memory"
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["CORS_ORIGINS"] = "http://localhost:3000"
os.environ["PAYSTACK_SECRET_KEY"] = "sk_test_dummy_for_unit_tests"
os.environ["MEDIA_DIR"] = os.path.join(_tmp, "media")
os.environ["DELIVERY_FEE_GHS"] = "20"
os.environ["FREE_DELIVERY_THRESHOLD_GHS"] = "500"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

import app.models
from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.db.session import Base, SessionLocal, engine, utcnow
from app.main import app
from app.models.user import Role, User
from app.services import email as mail

PASSWORD = "Sup3r-secure-pass"


@pytest.fixture(scope="session", autouse=True)
def schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


@pytest.fixture(autouse=True)
def fresh_db(schema):
    with engine.begin() as conn:
        if engine.dialect.name == "postgresql":
            # One round trip instead of one per table (matters on a remote database such as Neon).
            names = ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables)
            conn.exec_driver_sql(f"TRUNCATE {names} RESTART IDENTITY CASCADE")
        else:
            for table in reversed(Base.metadata.sorted_tables):
                conn.execute(table.delete())
    with SessionLocal() as db:
        db.add_all([Role(name="customer"), Role(name="admin")])
        db.commit()
    limiter.reset()
    mail.outbox.clear()
    yield


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


class Client(TestClient):
    """TestClient that behaves like the web app: keeps cookies and sends the CSRF header."""

    def csrf(self):
        self.get("/api/v1/auth/csrf")
        return self.cookies.get("ns_csrf")

    def request(self, method, url, *args, **kwargs):
        if method.upper() not in {"GET", "HEAD", "OPTIONS"}:
            headers = dict(kwargs.pop("headers", None) or {})
            token = self.cookies.get("ns_csrf")
            if token and "X-CSRF-Token" not in headers and "Authorization" not in headers:
                headers["X-CSRF-Token"] = token
            kwargs["headers"] = headers
        return super().request(method, url, *args, **kwargs)


@pytest.fixture
def client():
    with Client(app, base_url="http://testserver") as c:
        yield c


def make_user(db, email="ama@example.com", role="customer", verified=True, password=PASSWORD) -> User:
    role_row = db.scalar(select(Role).where(Role.name == role))
    user = User(
        email=email,
        password_hash=hash_password(password),
        first_name="Ama",
        last_name="Mensah",
        role_id=role_row.id,
        email_verified_at=utcnow() if verified else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login(client, email="ama@example.com", password=PASSWORD):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r


@pytest.fixture
def customer(db):
    return make_user(db)


@pytest.fixture
def admin(db):
    return make_user(db, email="admin@example.com", role="admin")


@pytest.fixture
def customer_client(client, customer):
    login(client)
    return client


@pytest.fixture
def admin_client(client, admin):
    login(client, "admin@example.com")
    return client
