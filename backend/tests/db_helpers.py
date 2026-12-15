"""In-memory SQLite-backed asyncpg connection adapter for unit and route tests."""

import re
import sqlite3
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

import asyncpg

_PARAM_RE = re.compile(r"\$(\d+)")

_UUID_COLUMNS = {"id", "user_id", "conversation_id"}
_DATETIME_COLUMNS = {
    "created_at",
    "updated_at",
    "expires_at",
    "revoked_at",
    "deleted_at",
    "pinned_at",
}
_BOOL_COLUMNS = {"is_active", "is_pinned"}

_SQLITE_SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    hashed_password TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE refresh_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New chat',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    model TEXT,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    pinned_at TEXT
);

CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    model TEXT
);
"""


def _bind_arg(value: Any) -> Any:
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, datetime):
        dt = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    if isinstance(value, bool):
        return int(value)
    return value


def _decode_cell(col: str, value: Any) -> Any:
    if value is None:
        return None
    if col in _UUID_COLUMNS and isinstance(value, str):
        return uuid.UUID(value)
    if col in _DATETIME_COLUMNS and isinstance(value, str):
        dt = datetime.fromisoformat(value)
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    if col in _BOOL_COLUMNS:
        return bool(value)
    return value


def _translate_sql(sql: str, args: tuple[Any, ...]) -> tuple[str, list[Any]]:
    bound_params: list[Any] = []

    def _replace(match: re.Match[str]) -> str:
        idx = int(match.group(1)) - 1
        bound_params.append(_bind_arg(args[idx]))
        return "?"

    sqlite_sql = _PARAM_RE.sub(_replace, sql)
    return sqlite_sql, bound_params


class FakeAsyncpgConnection:
    """Minimal asyncpg.Connection-compatible adapter backed by SQLite in-memory."""

    def __init__(self, conn: sqlite3.Connection) -> None:
        self._conn = conn
        self._savepoint_seq = 0

    def _run(
        self, sql: str, args: tuple[Any, ...], *, fetch: bool
    ) -> list[dict[str, Any]]:
        sqlite_sql, params = _translate_sql(sql, args)
        cur = self._conn.cursor()
        try:
            cur.execute(sqlite_sql, params)
            rows: list[dict[str, Any]] = []
            if fetch and cur.description:
                col_names = [desc[0] for desc in cur.description]
                for raw_row in cur.fetchall():
                    rows.append(
                        {
                            col: _decode_cell(col, raw_row[i])
                            for i, col in enumerate(col_names)
                        }
                    )
            if not self._conn.in_transaction:
                self._conn.commit()
            return rows
        except sqlite3.IntegrityError as exc:
            if "UNIQUE constraint failed" in str(exc):
                raise asyncpg.UniqueViolationError(str(exc)) from exc
            raise
        finally:
            cur.close()

    async def fetch(self, query: str, *args: Any) -> list[Any]:
        return self._run(query, args, fetch=True)

    async def fetchrow(self, query: str, *args: Any) -> dict[str, Any] | None:
        rows = self._run(query, args, fetch=True)
        return rows[0] if rows else None

    async def fetchval(self, query: str, *args: Any) -> Any:
        sqlite_sql, params = _translate_sql(query, args)
        cur = self._conn.cursor()
        try:
            cur.execute(sqlite_sql, params)
            row = cur.fetchone()
            if not row:
                return None
            col_name = cur.description[0][0] if cur.description else ""
            return _decode_cell(col_name, row[0])
        finally:
            cur.close()

    async def execute(self, query: str, *args: Any) -> str:
        self._run(query, args, fetch=False)
        return "OK"

    @asynccontextmanager
    async def transaction(self):
        self._savepoint_seq += 1
        sp = f"sp_{self._savepoint_seq}"
        self._conn.execute(f"SAVEPOINT {sp}")
        try:
            yield
        except Exception:
            self._conn.execute(f"ROLLBACK TO SAVEPOINT {sp}")
            self._conn.execute(f"RELEASE SAVEPOINT {sp}")
            raise
        else:
            self._conn.execute(f"RELEASE SAVEPOINT {sp}")

    def close(self) -> None:
        self._conn.close()


def create_test_db() -> FakeAsyncpgConnection:
    """Create an isolated in-memory SQLite database wrapped in FakeAsyncpgConnection."""
    conn = sqlite3.connect(":memory:", check_same_thread=False)
    conn.executescript(_SQLITE_SCHEMA)
    return FakeAsyncpgConnection(conn)
