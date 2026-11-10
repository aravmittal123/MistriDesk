import pytest
from pydantic import ValidationError

from app.core.config import Settings


@pytest.mark.parametrize(
    "changes",
    [
        {"DEBUG": True},
        {"COOKIE_SECURE": False},
        {"DATABASE_URL": "sqlite+aiosqlite:///unsafe.db"},
        {"CORS_ORIGINS": ["*"]},
        {"CORS_ORIGINS": ["http://example.test"]},
        {"TRUSTED_HOSTS": ["*"]},
    ],
)
def test_production_rejects_unsafe_settings(changes):
    values = {
        "ENVIRONMENT": "production",
        "COOKIE_SECURE": True,
        "DATABASE_URL": "postgresql+asyncpg://user:placeholder@localhost/db",
        "CORS_ORIGINS": ["https://example.test"],
        "TRUSTED_HOSTS": ["example.test"],
    }
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **(values | changes))


def test_hosted_origin_and_managed_postgres_url():
    settings = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        COOKIE_SECURE=True,
        PUBLIC_ORIGIN="https://mistridesk.example.test/",
        DATABASE_URL="postgresql://user:example@private-db:5432/workshop",
    )
    assert settings.DATABASE_URL == "postgresql+asyncpg://user:example@private-db:5432/workshop"
    assert settings.CORS_ORIGINS == ["https://mistridesk.example.test"]
    assert settings.TRUSTED_HOSTS == ["mistridesk.example.test", "127.0.0.1", "localhost"]
