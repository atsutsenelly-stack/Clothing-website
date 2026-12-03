from app.core.config import Settings


def test_neon_style_url_is_normalised_for_psycopg():
    url = "postgresql://user:pw@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    s = Settings(database_url=url, _env_file=None)
    assert s.database_url == "postgresql+psycopg://user:pw@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require"
    assert Settings(database_url="postgres://u:p@h/db", _env_file=None).database_url.startswith("postgresql+psycopg://")


def test_production_refuses_weak_settings():
    import pytest

    with pytest.raises(ValueError):
        Settings(environment="production", jwt_secret="short", cookie_secure=True, _env_file=None)
    with pytest.raises(ValueError):
        Settings(environment="production", jwt_secret="x" * 40, cookie_secure=False, _env_file=None)
