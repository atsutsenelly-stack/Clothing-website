"""Application settings, loaded from environment variables / backend/.env."""
import secrets
from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "postgresql+psycopg://nellyshop:nellyshop@localhost:5432/nellyshop"

    jwt_secret: str = Field(default="", repr=False)
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 30

    cors_origins: str = "http://localhost:3000"
    frontend_url: str = "http://localhost:3000"
    public_api_url: str = "http://localhost:8000"
    cookie_secure: bool = False
    cookie_domain: str | None = None

    paystack_secret_key: str = Field(default="", repr=False)
    paystack_public_key: str = ""
    paystack_base_url: str = "https://api.paystack.co"

    email_backend: Literal["console", "smtp", "memory"] = "console"
    email_from: str = "NellyShop <no-reply@example.com>"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = Field(default="", repr=False)
    smtp_starttls: bool = True

    delivery_fee_ghs: float = 0
    free_delivery_threshold_ghs: float = 0
    require_verified_email_for_checkout: bool = True

    max_request_bytes: int = 1_000_000          # JSON bodies
    max_upload_bytes: int = 5_000_000           # product images
    media_dir: str = "media"
    enable_docs: bool | None = None

    # Abuse protection
    login_max_failures: int = 8
    login_lockout_minutes: int = 15

    @field_validator("database_url")
    @classmethod
    def _psycopg_driver(cls, v: str) -> str:
        # Accept the URL exactly as Neon/Heroku/etc. print it ("postgres://" or "postgresql://")
        # and select the psycopg 3 driver; drop libpq-only options psycopg may not accept.
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                v = "postgresql+psycopg://" + v[len(prefix):]
        return v.replace("&channel_binding=require", "").replace("?channel_binding=require&", "?")

    @field_validator("cookie_domain", mode="before")
    @classmethod
    def _empty_domain(cls, v):
        return v or None

    @model_validator(mode="after")
    def _check_secrets(self):
        if self.environment == "production":
            if len(self.jwt_secret) < 32:
                raise ValueError("JWT_SECRET must be at least 32 characters in production")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production")
        elif not self.jwt_secret:
            # Development convenience: a random per-process secret (sessions reset on restart).
            # Production refuses to start without a real JWT_SECRET (validated above).
            self.jwt_secret = secrets.token_urlsafe(48)
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def delivery_fee_pesewas(self) -> int:
        return round(self.delivery_fee_ghs * 100)

    @property
    def free_delivery_threshold_pesewas(self) -> int:
        return round(self.free_delivery_threshold_ghs * 100)

    @property
    def docs_enabled(self) -> bool:
        return self.enable_docs if self.enable_docs is not None else self.environment != "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
