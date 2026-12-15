import uuid
from collections.abc import Sequence
from datetime import datetime, timezone

from app.db.pool import DBConnection
from app.models.conversation import Conversation
from app.models.message import Message, MessageRole

_CONVERSATION_COLUMNS = (
    "id, user_id, title, created_at, updated_at, deleted_at, model, is_pinned, pinned_at"
)
_MESSAGE_COLUMNS = "id, conversation_id, role, content, created_at, model"


class ChatError(Exception):
    """Domain error raised for chat access or lookup failures."""

    def __init__(self, message: str, status_code: int = 404):
        self.message = message
        self.status_code = status_code


def _parse_uuid(
    value: uuid.UUID | str, *, error_message: str = "Conversation not found."
) -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(value)
    except (ValueError, TypeError) as exc:
        raise ChatError(error_message, status_code=404) from exc


async def list_conversations(
    db: DBConnection, user_id: uuid.UUID | str
) -> list[Conversation]:
    """List non-deleted conversations for a user, pinned first then latest activity."""
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    rows = await db.fetch(
        f"""
        SELECT {_CONVERSATION_COLUMNS}
        FROM conversations
        WHERE user_id = $1 AND deleted_at IS NULL
        ORDER BY is_pinned DESC, pinned_at DESC NULLS LAST, updated_at DESC
        """,
        owner_id,
    )
    return [Conversation.from_row(row) for row in rows]


async def create_conversation(
    db: DBConnection, user_id: uuid.UUID | str, model: str | None = None
) -> Conversation:
    """Create a new conversation owned by `user_id`."""
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    now = datetime.now(timezone.utc)
    row = await db.fetchrow(
        f"""
        INSERT INTO conversations (id, user_id, title, created_at, updated_at, model)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING {_CONVERSATION_COLUMNS}
        """,
        uuid.uuid4(),
        owner_id,
        "New chat",
        now,
        now,
        model,
    )
    if row is None:
        raise RuntimeError("Failed to create conversation record.")
    return Conversation.from_row(row)


async def get_owned_conversation(
    db: DBConnection, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str
) -> Conversation:
    """Fetch an active conversation verifying ownership."""
    conv_id = _parse_uuid(conversation_id)
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    row = await db.fetchrow(
        f"""
        SELECT {_CONVERSATION_COLUMNS}
        FROM conversations
        WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
        """,
        conv_id,
        owner_id,
    )
    if row is None:
        raise ChatError("Conversation not found.", status_code=404)
    if row is None:
        raise RuntimeError("Failed to create conversation record.")
    return Conversation.from_row(row)


async def get_conversation_with_messages(
    db: DBConnection, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str
) -> Conversation:
    """Fetch an owned conversation along with its messages ordered oldest first."""
    conversation = await get_owned_conversation(db, conversation_id, user_id)
    rows = await db.fetch(
        f"""
        SELECT {_MESSAGE_COLUMNS}
        FROM messages
        WHERE conversation_id = $1
        ORDER BY created_at ASC
        """,
        conversation.id,
    )
    conversation.loaded_messages = [Message.from_row(row) for row in rows]
    return conversation


async def get_message_history(
    db: DBConnection, conversation_id: uuid.UUID | str, limit: int = 20
) -> list[dict[str, str]]:
    """Return recent history formatted for the LLM call, trimmed to `limit` messages."""
    conv_id = _parse_uuid(conversation_id)
    rows = await db.fetch(
        """
        SELECT role, content
        FROM messages
        WHERE conversation_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        """,
        conv_id,
        limit,
    )
    return [
        {"role": str(row["role"]), "content": row["content"]} for row in reversed(rows)
    ]


async def create_user_message(
    db: DBConnection,
    conversation_id: uuid.UUID | str,
    user_id: uuid.UUID | str,
    content: str,
) -> tuple[Message, bool]:
    """Persist a user prompt and report whether it is the conversation's first message."""
    conversation = await get_owned_conversation(db, conversation_id, user_id)
    now = datetime.now(timezone.utc)

    async with db.transaction():
        existing = await db.fetchval(
            "SELECT 1 FROM messages WHERE conversation_id = $1 LIMIT 1",
            conversation.id,
        )
        is_first_message = existing is None
        row = await db.fetchrow(
            f"""
            INSERT INTO messages (id, conversation_id, role, content, created_at, model)
            VALUES ($1, $2, $3, $4, $5, NULL)
            RETURNING {_MESSAGE_COLUMNS}
            """,
            uuid.uuid4(),
            conversation.id,
            MessageRole.user.value,
            content,
            now,
        )

    if row is None:
        raise RuntimeError("Failed to create user message record.")
    return Message.from_row(row), is_first_message


async def save_assistant_message(
    db: DBConnection,
    conversation_id: uuid.UUID | str,
    content: str,
    model: str,
    is_first_message: bool,
    user_content: str,
) -> tuple[Message, str]:
    """Persist an assistant reply and update conversation title/model metadata."""
    conv_id = _parse_uuid(conversation_id)
    now = datetime.now(timezone.utc)
    new_title = user_content[:50] if is_first_message else None

    async with db.transaction():
        msg_row = await db.fetchrow(
            f"""
            INSERT INTO messages (id, conversation_id, role, content, created_at, model)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING {_MESSAGE_COLUMNS}
            """,
            uuid.uuid4(),
            conv_id,
            MessageRole.assistant.value,
            content,
            now,
            model,
        )
        conv_row = await db.fetchrow(
            """
            UPDATE conversations
            SET title = COALESCE($1, title),
                model = $2,
                updated_at = $3
            WHERE id = $4
            RETURNING title
            """,
            new_title,
            model,
            now,
            conv_id,
        )
        if conv_row is None:
            raise ChatError("Conversation not found.", status_code=404)

    if msg_row is None:
        raise RuntimeError("Failed to create assistant message record.")
    return Message.from_row(msg_row), conv_row["title"]


async def soft_delete_conversation(
    db: DBConnection, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str
) -> None:
    """Soft-delete an owned conversation by setting `deleted_at`."""
    conv_id = _parse_uuid(conversation_id)
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    deleted_id = await db.fetchval(
        """
        UPDATE conversations
        SET deleted_at = $1
        WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
        RETURNING id
        """,
        datetime.now(timezone.utc),
        conv_id,
        owner_id,
    )
    if deleted_id is None:
        raise ChatError("Conversation not found.", status_code=404)


async def rename_conversation(
    db: DBConnection,
    conversation_id: uuid.UUID | str,
    user_id: uuid.UUID | str,
    title: str,
) -> Conversation:
    """Rename an owned, active conversation."""
    conv_id = _parse_uuid(conversation_id)
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    cleaned_title = title.strip()
    if not cleaned_title or len(cleaned_title) > 255:
        raise ChatError(
            "Conversation title must be between 1 and 255 characters.",
            status_code=422,
        )
    row = await db.fetchrow(
        f"""
        UPDATE conversations
        SET title = $1
        WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
        RETURNING {_CONVERSATION_COLUMNS}
        """,
        cleaned_title,
        conv_id,
        owner_id,
    )
    if row is None:
        raise ChatError("Conversation not found.", status_code=404)
    return Conversation.from_row(row)


async def set_conversation_pinned(
    db: DBConnection,
    conversation_id: uuid.UUID | str,
    user_id: uuid.UUID | str,
    is_pinned: bool,
) -> Conversation:
    """Pin or unpin an owned, active conversation."""
    conv_id = _parse_uuid(conversation_id)
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    pinned_at = datetime.now(timezone.utc) if is_pinned else None
    row = await db.fetchrow(
        f"""
        UPDATE conversations
        SET is_pinned = $1,
            pinned_at = $2
        WHERE id = $3 AND user_id = $4 AND deleted_at IS NULL
        RETURNING {_CONVERSATION_COLUMNS}
        """,
        is_pinned,
        pinned_at,
        conv_id,
        owner_id,
    )
    if row is None:
        raise ChatError("Conversation not found.", status_code=404)
    return Conversation.from_row(row)


async def soft_delete_conversations(
    db: DBConnection,
    conversation_ids: Sequence[uuid.UUID | str],
    user_id: uuid.UUID | str,
) -> list[uuid.UUID]:
    """Soft-delete multiple owned conversations in a single query."""
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    unique_ids: list[uuid.UUID] = []
    seen: set[uuid.UUID] = set()
    for raw_id in conversation_ids:
        parsed = _parse_uuid(raw_id)
        if parsed not in seen:
            seen.add(parsed)
            unique_ids.append(parsed)

    if not unique_ids:
        return []

    placeholders = ", ".join(f"${i}" for i in range(3, 3 + len(unique_ids)))
    rows = await db.fetch(
        f"""
        UPDATE conversations
        SET deleted_at = $1
        WHERE user_id = $2
          AND deleted_at IS NULL
          AND id IN ({placeholders})
        RETURNING id
        """,
        datetime.now(timezone.utc),
        owner_id,
        *unique_ids,
    )
    return [row["id"] for row in rows]
