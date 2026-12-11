"""Domain record dataclasses mapping PostgreSQL tables."""

from app.models.conversation import Conversation
from app.models.message import Message, MessageRole
from app.models.refresh_token import RefreshToken
from app.models.user import User, UserRole

__all__ = [
    "Conversation",
    "Message",
    "MessageRole",
    "RefreshToken",
    "User",
    "UserRole",
]
