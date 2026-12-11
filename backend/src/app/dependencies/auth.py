import uuid

import structlog
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.db.pool import DBConnection, get_db
from app.logger import get_logger
from app.models.user import User
from app.utils.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)
logger = get_logger(__name__)

_USER_BY_ID_SQL = """
SELECT id, email, hashed_password, full_name, role, is_active, created_at, updated_at
FROM users
WHERE id = $1
"""


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: DBConnection = Depends(get_db),
) -> User:
    """Validate the Bearer access JWT and return the active authenticated user."""
    if credentials is None:
        logger.debug("Missing bearer credentials")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated"
        )

    payload = decode_access_token(credentials.credentials)
    if payload is None:
        logger.warning("Invalid or expired access token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token"
        )

    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except (KeyError, ValueError, TypeError):
        logger.warning("Malformed subject claim in access token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token"
        )

    row = await db.fetchrow(_USER_BY_ID_SQL, user_id)
    user = User.from_row(row) if row is not None else None
    if user is None or not user.is_active:
        logger.warning("Token user not found or inactive", user_id=str(user_id))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found"
        )

    structlog.contextvars.bind_contextvars(user_id=str(user.id))
    return user
