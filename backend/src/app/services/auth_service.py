import uuid
from datetime import datetime, timezone

import asyncpg

from app.db.pool import DBConnection
from app.logger import get_logger
from app.models.user import User, UserRole
from app.utils.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)

logger = get_logger(__name__)

_USER_COLUMNS = (
    "id, email, hashed_password, full_name, role, is_active, created_at, updated_at"
)


class AuthError(Exception):
    """Domain error raised for authentication or session failures."""

    def __init__(self, message: str, status_code: int = 400):
        self.message = message
        self.status_code = status_code


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


async def register_user(
    db: DBConnection, email: str, password: str, full_name: str | None
) -> User:
    """Create a new user account, raising AuthError(409) if the email already exists."""
    existing = await db.fetchval("SELECT 1 FROM users WHERE email = $1", email)
    if existing is not None:
        logger.warning("Registration conflict: email already exists")
        raise AuthError("An account with this email already exists.", status_code=409)

    now = datetime.now(timezone.utc)
    try:
        row = await db.fetchrow(
            f"""
            INSERT INTO users (id, email, hashed_password, full_name, role, is_active, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING {_USER_COLUMNS}
            """,
            uuid.uuid4(),
            email,
            hash_password(password),
            full_name,
            UserRole.user.value,
            True,
            now,
            now,
        )
    except asyncpg.UniqueViolationError as exc:
        logger.warning("Registration conflict: email already exists")
        raise AuthError(
            "An account with this email already exists.", status_code=409
        ) from exc

    if row is None:
        raise RuntimeError("Failed to create user record.")
    user = User.from_row(row)
    logger.info("User registered", user_id=str(user.id))
    return user


async def authenticate_user(db: DBConnection, email: str, password: str) -> User:
    """Verify email and password credentials and return the active user."""
    row = await db.fetchrow(
        f"SELECT {_USER_COLUMNS} FROM users WHERE email = $1",
        email,
    )
    user = User.from_row(row) if row is not None else None
    if not user or not verify_password(password, user.hashed_password):
        # Deliberately identical message for "no such user" and "wrong password" —
        # distinguishing them lets an attacker enumerate valid emails.
        logger.warning("Login failed: invalid credentials")
        raise AuthError("Invalid email or password.", status_code=401)
    if not user.is_active:
        logger.warning("Login failed: account inactive", user_id=str(user.id))
        raise AuthError("This account has been deactivated.", status_code=403)
    logger.info("User logged in", user_id=str(user.id))
    return user


async def issue_tokens(db: DBConnection, user: User) -> tuple[str, str, datetime]:
    """Issue a new access JWT and persist a hashed refresh token for the user."""
    access_token = create_access_token(str(user.id))
    raw_refresh, token_hash, expires_at = generate_refresh_token()
    now = datetime.now(timezone.utc)

    await db.execute(
        """
        INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
        VALUES ($1, $2, $3, $4, $5)
        """,
        uuid.uuid4(),
        user.id,
        token_hash,
        expires_at,
        now,
    )
    return access_token, raw_refresh, expires_at


async def rotate_refresh_token(
    db: DBConnection, raw_refresh: str
) -> tuple[User, str, str, datetime]:
    """Rotate a valid refresh token and detect token reuse compromise."""
    token_hash = hash_refresh_token(raw_refresh)
    record = await db.fetchrow(
        """
        SELECT id, user_id, token_hash, expires_at, revoked_at, created_at
        FROM refresh_tokens
        WHERE token_hash = $1
        """,
        token_hash,
    )

    if record is None:
        logger.warning("Refresh failed: unknown token")
        raise AuthError("Invalid session. Please log in again.", status_code=401)

    now = datetime.now(timezone.utc)
    if record["revoked_at"] is not None:
        # Reuse of an already-rotated token — treat as compromise and kill every
        # active session for this user.
        logger.warning(
            "Refresh token reuse detected, revoking all sessions",
            user_id=str(record["user_id"]),
        )
        await db.execute(
            """
            UPDATE refresh_tokens
            SET revoked_at = $1
            WHERE user_id = $2 AND revoked_at IS NULL
            """,
            now,
            record["user_id"],
        )
        raise AuthError(
            "Session invalidated for security reasons. Please log in again.",
            status_code=401,
        )

    if _ensure_utc(record["expires_at"]) < now:
        logger.info("Refresh failed: session expired", user_id=str(record["user_id"]))
        raise AuthError("Session expired. Please log in again.", status_code=401)

    user_row = await db.fetchrow(
        f"SELECT {_USER_COLUMNS} FROM users WHERE id = $1",
        record["user_id"],
    )
    user = User.from_row(user_row) if user_row is not None else None
    if not user or not user.is_active:
        logger.warning(
            "Refresh failed: account unavailable", user_id=str(record["user_id"])
        )
        raise AuthError("Account unavailable.", status_code=403)

    access_token = create_access_token(str(user.id))
    raw_new_refresh, new_hash, new_expires = generate_refresh_token()

    async with db.transaction():
        await db.execute(
            "UPDATE refresh_tokens SET revoked_at = $1 WHERE id = $2",
            now,
            record["id"],
        )
        await db.execute(
            """
            INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
            VALUES ($1, $2, $3, $4, $5)
            """,
            uuid.uuid4(),
            user.id,
            new_hash,
            new_expires,
            now,
        )

    logger.info("Refresh token rotated", user_id=str(user.id))
    return user, access_token, raw_new_refresh, new_expires


async def revoke_refresh_token(db: DBConnection, raw_refresh: str) -> None:
    """Revoke an active refresh token if present."""
    token_hash = hash_refresh_token(raw_refresh)
    row = await db.fetchrow(
        """
        UPDATE refresh_tokens
        SET revoked_at = $1
        WHERE token_hash = $2 AND revoked_at IS NULL
        RETURNING user_id
        """,
        datetime.now(timezone.utc),
        token_hash,
    )
    if row is not None:
        logger.info("User logged out", user_id=str(row["user_id"]))
