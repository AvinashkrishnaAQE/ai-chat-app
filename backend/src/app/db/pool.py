import re
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any, Protocol

import asyncpg

from app.config import settings

_pool: asyncpg.Pool | None = None
_DRIVER_PREFIX_RE = re.compile(r"^postgres(?:ql)?(?:\+[^:]+)?://")


class DBTransaction(Protocol):
    """Structural protocol for async database transaction contexts."""

    def __aenter__(self) -> Any: ...

    def __aexit__(self, exc_type: Any, exc_val: Any, exc_tb: Any, /) -> Any: ...


class DBConnection(Protocol):
    """Structural protocol implemented by asyncpg.Connection and test adapters."""

    async def fetch(self, query: str, *args: Any) -> list[Any]: ...

    async def fetchrow(self, query: str, *args: Any) -> Any | None: ...

    async def fetchval(self, query: str, *args: Any) -> Any: ...

    async def execute(self, query: str, *args: Any) -> str: ...

    def transaction(self) -> DBTransaction: ...


def normalize_postgres_dsn(dsn: str) -> str:
    """Convert SQLAlchemy-style Postgres URLs (e.g. postgresql+psycopg2://) to postgresql://."""
    return _DRIVER_PREFIX_RE.sub("postgresql://", dsn.strip(), count=1)


async def _ensure_schema_columns(pool: asyncpg.Pool) -> None:
    """Apply idempotent column additions needed on existing databases."""
    async with pool.acquire() as conn:
        await conn.execute(
            """
            ALTER TABLE conversations
                ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE
            """
        )
        await conn.execute(
            """
            ALTER TABLE conversations
                ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ
            """
        )


async def init_db_pool() -> asyncpg.Pool:
    """Create the shared asyncpg connection pool on application startup."""
    global _pool
    if _pool is None:
        dsn = normalize_postgres_dsn(settings.DATABASE_URL)
        _pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=10)
        await _ensure_schema_columns(_pool)
    return _pool


async def close_db_pool() -> None:
    """Gracefully close the shared asyncpg connection pool on shutdown."""
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> asyncpg.Pool:
    """Return the active asyncpg pool or raise if uninitialized."""
    if _pool is None:
        raise RuntimeError("Database pool is not initialized.")
    return _pool


@asynccontextmanager
async def acquire_connection() -> AsyncGenerator[DBConnection, None]:
    """Acquire a pooled PostgreSQL connection for background or streaming tasks."""
    pool = get_pool()
    async with pool.acquire() as conn:
        yield conn


async def get_db() -> AsyncGenerator[DBConnection, None]:
    """FastAPI dependency yielding a pooled PostgreSQL connection per request."""
    async with acquire_connection() as conn:
        yield conn
