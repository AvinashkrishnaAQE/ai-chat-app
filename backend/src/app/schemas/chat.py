import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class ConversationListItem(BaseModel):
    id: uuid.UUID
    title: str
    model: str | None
    updated_at: datetime
    is_pinned: bool = False
    pinned_at: datetime | None = None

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
    is_pinned: bool = False
    pinned_at: datetime | None = None
    messages: list[MessageOut]

    model_config = ConfigDict(from_attributes=True)


class ModelInfo(BaseModel):
    id: str
    label: str


class ConversationCreate(BaseModel):
    model: str | None = None


class ConversationUpdate(BaseModel):
    title: str | None = Field(
        default=None, min_length=1, max_length=255, description="Updated conversation title"
    )
    is_pinned: bool | None = Field(
        default=None, description="Whether the conversation is pinned to the top"
    )

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value

    @model_validator(mode="after")
    def require_at_least_one_field(self) -> "ConversationUpdate":
        if self.title is None and self.is_pinned is None:
            raise ValueError("At least one field (title or is_pinned) must be provided")
        return self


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
