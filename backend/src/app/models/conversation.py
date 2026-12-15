import uuid
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from app.models.message import Message


@dataclass(slots=True)
class Conversation:
    """Domain record representing a row in the `conversations` table."""

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None
    model: str | None
    is_pinned: bool = False
    pinned_at: datetime | None = None
    loaded_messages: list["Message"] = field(default_factory=list)

    @classmethod
    def from_row(cls, row: Mapping[str, Any]) -> "Conversation":
        return cls(
            id=row["id"],
            user_id=row["user_id"],
            title=row["title"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            deleted_at=row["deleted_at"],
            model=row["model"],
            is_pinned=bool(row["is_pinned"]) if "is_pinned" in row else False,
            pinned_at=row["pinned_at"] if "pinned_at" in row else None,
        )
