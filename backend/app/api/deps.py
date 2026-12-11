from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
import structlog
from app.db.session import get_db
from app.core.logging import get_logger
from app.core.security import decode_access_token
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)
logger = get_logger(__name__)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        logger.debug("Missing bearer credentials")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    payload = decode_access_token(credentials.credentials)
    if payload is None:
        logger.warning("Invalid or expired access token")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    user = db.get(User, payload["sub"])
    if user is None or not user.is_active:
        logger.warning("Token user not found or inactive", user_id=str(payload["sub"]))
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    structlog.contextvars.bind_contextvars(user_id=str(user.id))
    return user