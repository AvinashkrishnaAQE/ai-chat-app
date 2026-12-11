import enum
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any


class MessageRole(str, enum.Enum):
    user = "user"
    assistant = "assistant"


@dataclass(slots=True)
class Message:
    """Domain record representing a row in the `messages` table."""

    id: uuid.UUID
    conversation_id: uuid.UUID
    role: MessageRole
    content: str
    created_at: datetime
    model: str | None

    @classmethod
    def from_row(cls, row: Mapping[str, Any]) -> "Message":
        return cls(
            id=row["id"],
            conversation_id=row["conversation_id"],
            role=MessageRole(row["role"]),
            content=row["content"],
            created_at=row["created_at"],
            model=row["model"],
        )
