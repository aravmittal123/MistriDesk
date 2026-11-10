from collections.abc import AsyncGenerator

from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import get_settings

settings = get_settings()


# Detect the database type.
IS_SQLITE = settings.DATABASE_URL.startswith("sqlite+aiosqlite")


# Engine configuration
engine_options = {
    "echo": settings.DB_ECHO,
    "pool_pre_ping": True,
}


# PostgreSQL connection pooling
if not IS_SQLITE:
    engine_options.update(
        {
            "pool_size": 10,
            "max_overflow": 20,
            "pool_timeout": 30,
            "pool_recycle": 1800,
        }
    )


# Create asynchronous database engine.
engine = create_async_engine(
    settings.DATABASE_URL,
    **engine_options,
)

if IS_SQLITE:

    @event.listens_for(engine.sync_engine, "connect")
    def sqlite_foreign_keys(connection, record):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=10000")
        cursor.close()


# Session factory
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autoflush=False,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Provide one database session per request.

    Transaction commits are handled explicitly
    by the service layer.
    """

    async with AsyncSessionLocal() as session:
        try:
            yield session

        except Exception:
            await session.rollback()
            raise


async def check_database_connection() -> bool:
    """
    Verify that the database accepts queries.
    """

    from sqlalchemy import text

    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
            await connection.execute(text("SELECT version_num FROM alembic_version"))

        return True

    except Exception:
        return False


async def close_database_connection() -> None:
    """
    Release database connections during shutdown.
    """

    await engine.dispose()
