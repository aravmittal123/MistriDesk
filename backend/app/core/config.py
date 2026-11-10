from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve the backend root directory.
# config.py -> core -> app -> backend
BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """
    Central configuration for the MistriDesk backend.

    Environment variables override default values.
    """

    # Application
    APP_NAME: str = "MistriDesk"
    APP_VERSION: str = "0.1.0"

    ENVIRONMENT: Literal[
        "development",
        "testing",
        "production",
    ] = "development"

    DEBUG: bool = False
    SESSION_COOKIE_NAME: str = "mistridesk_session"
    SESSION_TTL_SECONDS: int = Field(default=28800, ge=300, le=604800)
    COOKIE_SECURE: bool = False
    PUBLIC_ORIGIN: str = ""
    FRONTEND_DIST: Path | None = None
    TRUSTED_HOSTS: list[str] = Field(
        default_factory=lambda: ["localhost", "127.0.0.1", "testserver"]
    )
    ALLOW_REGISTRATION: bool = True
    EXTRACTION_PROVIDER: str = "disabled"
    EXTRACTION_URL: str = ""
    EXTRACTION_API_KEY: SecretStr | None = None
    EXTRACTION_MODEL: str = ""
    GNANI_TTS_MODEL: str = "timbre-v3.0"
    GNANI_TTS_VOICE: str = ""
    LOG_LEVEL: str = "INFO"

    @model_validator(mode="after")
    def production_safety(self):
        if self.PUBLIC_ORIGIN:
            origin = urlsplit(self.PUBLIC_ORIGIN)
            if (
                origin.scheme != "https"
                or not origin.hostname
                or origin.username is not None
                or origin.path not in ("", "/")
                or origin.query
                or origin.fragment
            ):
                raise ValueError("PUBLIC_ORIGIN must be an HTTPS origin")
            self.CORS_ORIGINS = [self.PUBLIC_ORIGIN.rstrip("/")]
            self.TRUSTED_HOSTS = [origin.hostname, "127.0.0.1", "localhost"]
        if self.ENVIRONMENT == "production":
            if self.DEBUG or self.DB_ECHO or not self.COOKIE_SECURE:
                raise ValueError("Production requires secure cookies and disabled debug/DB echo")
            if not self.DATABASE_URL.startswith("postgresql+asyncpg://"):
                raise ValueError("Production requires PostgreSQL with asyncpg")
            if not self.CORS_ORIGINS or any(
                not x.startswith("https://") for x in self.CORS_ORIGINS
            ):
                raise ValueError("Production requires explicit HTTPS frontend origins")
            if "*" in self.TRUSTED_HOSTS:
                raise ValueError("Production requires explicit trusted hosts")
        for url in (self.GNANI_STT_URL, self.GNANI_TTS_URL, self.EXTRACTION_URL):
            if url and not url.startswith("https://"):
                raise ValueError("Provider endpoints must use HTTPS")
        return self

    # API
    API_V1_PREFIX: str = "/api/v1"

    # Frontend origins
    CORS_ORIGINS: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://localhost:5173",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173",
        ]
    )

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./mistridesk.db"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def use_async_postgres_driver(cls, value):
        if isinstance(value, str) and value.startswith(("postgresql://", "postgres://")):
            return "postgresql+asyncpg://" + value.split("://", 1)[1]
        return value

    # Database connection settings
    DB_ECHO: bool = False

    # Gnani AI
    GNANI_API_KEY: SecretStr | None = None

    GNANI_STT_URL: str = "https://api.vachana.ai/stt/v3"

    GNANI_TTS_URL: str = "https://api.vachana.ai/api/v1/tts/inference"

    GNANI_REQUEST_TIMEOUT: int = Field(
        default=30,
        ge=5,
        le=120,
    )

    # Voice processing
    MAX_AUDIO_DURATION_SECONDS: int = Field(
        default=30,
        ge=1,
        le=300,
    )

    MAX_AUDIO_SIZE_MB: int = Field(
        default=10,
        ge=1,
        le=50,
    )

    # Workshop defaults
    DEFAULT_TIMEZONE: str = "Asia/Kolkata"

    WORKSHOP_OPEN_HOUR: int = Field(
        default=9,
        ge=0,
        le=23,
    )

    WORKSHOP_CLOSE_HOUR: int = Field(
        default=19,
        ge=1,
        le=24,
    )

    # Model configuration
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @field_validator("CORS_ORIGINS")
    @classmethod
    def validate_cors_origins(
        cls,
        origins: list[str],
    ) -> list[str]:
        """
        Reject wildcard origins.

        Explicitly approved frontend origins are safer.
        """
        if "*" in origins:
            raise ValueError("Wildcard CORS origins are not permitted.")

        return origins

    @field_validator("WORKSHOP_CLOSE_HOUR")
    @classmethod
    def validate_closing_hour(cls, value: int) -> int:
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """
    Create settings once per Python process.

    Subsequent calls reuse the cached instance.
    """
    return Settings()
