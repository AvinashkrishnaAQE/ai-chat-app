import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.conversation import Conversation
from app.models.message import Message, MessageRole


class ChatError(Exception):
    """Domain error raised for chat access or lookup failures."""

    def __init__(self, message: str, status_code: int = 404):
        self.message = message
        self.status_code = status_code


def _parse_uuid(value: uuid.UUID | str, *, error_message: str = "Conversation not found.") -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError) as exc:
        raise ChatError(error_message, status_code=404) from exc


def list_conversations(db: Session, user_id: uuid.UUID | str) -> list[Conversation]:
    """List non-deleted conversations for a user ordered by latest activity."""
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    stmt = (
        select(Conversation)
        .where(Conversation.user_id == owner_id, Conversation.deleted_at.is_(None))
        .order_by(Conversation.updated_at.desc())
    )
    return list(db.scalars(stmt))


def create_conversation(
    db: Session, user_id: uuid.UUID | str, model: str | None = None
) -> Conversation:
    """Create a new conversation owned by `user_id`."""
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    conversation = Conversation(user_id=owner_id, model=model)
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def get_owned_conversation(
    db: Session, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str
) -> Conversation:
    """Fetch an active conversation verifying ownership."""
    conv_id = _parse_uuid(conversation_id)
    owner_id = _parse_uuid(user_id, error_message="User not found.")
    conversation = db.get(Conversation, conv_id)
    if not conversation or conversation.user_id != owner_id or conversation.deleted_at is not None:
        raise ChatError("Conversation not found.", status_code=404)
    return conversation


def get_conversation_with_messages(
    db: Session, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str
) -> Conversation:
    """Fetch an owned conversation along with its messages ordered oldest first."""
    conversation = get_owned_conversation(db, conversation_id, user_id)
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc())
    )
    conversation.loaded_messages = list(db.scalars(stmt))
    return conversation


def get_message_history(
    db: Session, conversation_id: uuid.UUID | str, limit: int = 20
) -> list[dict]:
    """Return recent history formatted for the LLM call, trimmed to `limit` messages."""
    conv_id = _parse_uuid(conversation_id)
    stmt = (
        select(Message)
        .where(Message.conversation_id == conv_id)
        .order_by(Message.created_at.desc())
        .limit(limit)
    )
    rows = list(db.scalars(stmt))[::-1]
    return [{"role": m.role.value, "content": m.content} for m in rows]


def create_user_message(
    db: Session, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str, content: str
) -> tuple[Message, bool]:
    """Persist a user prompt and report whether it is the conversation's first message."""
    conversation = get_owned_conversation(db, conversation_id, user_id)
    is_first_message = (
        db.scalar(select(Message).where(Message.conversation_id == conversation.id)) is None
    )
    user_message = Message(
        conversation_id=conversation.id, role=MessageRole.user, content=content
    )
    db.add(user_message)
    db.commit()
    db.refresh(user_message)
    return user_message, is_first_message


def save_assistant_message(
    db: Session,
    conversation_id: uuid.UUID | str,
    content: str,
    model: str,
    is_first_message: bool,
    user_content: str,
) -> tuple[Message, str]:
    """Persist an assistant reply and update conversation title/model metadata."""
    conv_id = _parse_uuid(conversation_id)
    conversation = db.get(Conversation, conv_id)
    if not conversation:
        raise ChatError("Conversation not found.", status_code=404)

    assistant_message = Message(
        conversation_id=conversation.id,
        role=MessageRole.assistant,
        content=content,
        model=model,
    )
    db.add(assistant_message)

    if is_first_message:
        conversation.title = user_content[:50]
    conversation.model = model
    conversation.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(assistant_message)
    return assistant_message, conversation.title


def soft_delete_conversation(
    db: Session, conversation_id: uuid.UUID | str, user_id: uuid.UUID | str
) -> None:
    """Soft-delete an owned conversation by setting `deleted_at`."""
    conversation = get_owned_conversation(db, conversation_id, user_id)
    conversation.deleted_at = datetime.now(timezone.utc)
    db.commit()
