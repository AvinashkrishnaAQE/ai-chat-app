import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ConversationListItem(BaseModel):
    id: uuid.UUID
    title: str
    model: str | None
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MessageOut(BaseModel):
    id: uuid.UUID
    role: str
    content: str
    model: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ConversationDetail(BaseModel):
    id: uuid.UUID
    title: str
    model: str | None
    messages: list[MessageOut]

    model_config = ConfigDict(from_attributes=True)


class ModelInfo(BaseModel):
    id: str
    label: str


class ConversationCreate(BaseModel):
    model: str | None = None


class ConversationUpdate(BaseModel):
    title: str = Field(
        ..., min_length=1, max_length=255, description="Updated conversation title"
    )

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class ConversationBulkDelete(BaseModel):
    ids: list[uuid.UUID] = Field(
        ..., min_length=1, max_length=100, description="Conversation IDs to delete"
    )


class ConversationBulkDeleteResult(BaseModel):
    deleted_ids: list[uuid.UUID]
    deleted_count: int


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1, description="User prompt text")
    model: str | None = Field(
        default=None, description="Model ID to use for completion"
    )

    @field_validator("content")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Message content cannot be empty")
        return stripped
