from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.db.pool import DBConnection, acquire_connection, get_db
from app.dependencies import get_current_user
from app.logger import get_logger
from app.models.user import User
from app.schemas.chat import (
    ConversationBulkDelete,
    ConversationBulkDeleteResult,
    ConversationCreate,
    ConversationDetail,
    ConversationListItem,
    ConversationUpdate,
    MessageCreate,
    ModelInfo,
)
from app.services import chat_service
from app.services.llm_service import (
    DEFAULT_MODEL,
    LLMError,
    MODEL_CATALOG,
    is_valid_model,
    stream_completion,
)
from app.utils.sse import format_sse_event

router = APIRouter(prefix="/chats", tags=["chats"])
logger = get_logger(__name__)


@router.get("/models", response_model=list[ModelInfo])
def list_models():
    return MODEL_CATALOG


@router.get("", response_model=list[ConversationListItem])
async def list_chats(
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    return await chat_service.list_conversations(db, current_user.id)


@router.post("", response_model=ConversationListItem, status_code=201)
async def create_chat(
    payload: ConversationCreate | None = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    model = (payload.model if payload else None) or DEFAULT_MODEL
    if not is_valid_model(model):
        logger.warning("Invalid model requested", model=model)
        raise HTTPException(status_code=400, detail=f"Unknown model: {model}")
    conversation = await chat_service.create_conversation(
        db, current_user.id, model=model
    )
    logger.info("Chat created", conversation_id=str(conversation.id), model=model)
    return conversation


@router.post("/bulk-delete", response_model=ConversationBulkDeleteResult)
async def bulk_delete_chats(
    payload: ConversationBulkDelete,
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    try:
        deleted_ids = await chat_service.soft_delete_conversations(
            db, payload.ids, current_user.id
        )
    except chat_service.ChatError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    logger.info("Chats bulk deleted", deleted_count=len(deleted_ids))
    return ConversationBulkDeleteResult(
        deleted_ids=deleted_ids, deleted_count=len(deleted_ids)
    )


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_chat(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    try:
        conversation = await chat_service.get_conversation_with_messages(
            db, conversation_id, current_user.id
        )
    except chat_service.ChatError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    return ConversationDetail(
        id=conversation.id,
        title=conversation.title,
        model=conversation.model,
        is_pinned=conversation.is_pinned,
        pinned_at=conversation.pinned_at,
        messages=conversation.loaded_messages,
    )


@router.post(
    "/{conversation_id}/messages",
    summary="Send a message and stream the assistant reply (SSE)",
    responses={
        200: {
            "description": "Server-Sent Events stream emitting token, done, and error events.",
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
        },
        400: {"description": "Invalid model or empty message"},
        404: {"description": "Conversation not found"},
    },
)
async def send_message(
    conversation_id: str,
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    model_id = payload.model or DEFAULT_MODEL
    if not is_valid_model(model_id):
        raise HTTPException(status_code=400, detail=f"Unknown model: {model_id}")

    try:
        _, is_first = await chat_service.create_user_message(
            db, conversation_id, current_user.id, payload.content
        )
    except chat_service.ChatError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    history = await chat_service.get_message_history(db, conversation_id)

    async def event_stream():
        full_reply = ""
        logger.info(
            "SSE stream started", conversation_id=conversation_id, model=model_id
        )
        try:
            async for chunk in stream_completion(model_id, history):
                full_reply += chunk
                yield format_sse_event("token", {"content": chunk})
        except LLMError as e:
            logger.warning(
                "SSE stream LLM error",
                conversation_id=conversation_id,
                model=model_id,
                error=e.message,
            )
            yield format_sse_event("error", {"detail": e.message})
            return

        # Acquire a fresh pooled connection because FastAPI closes request-scoped
        # Depends(get_db) before StreamingResponse finishes iterating.
        try:
            async with acquire_connection() as stream_db:
                assistant_message, conversation_title = (
                    await chat_service.save_assistant_message(
                        stream_db,
                        conversation_id,
                        full_reply,
                        model_id,
                        is_first,
                        payload.content,
                    )
                )
        except Exception:
            logger.exception(
                "Failed to save assistant reply",
                conversation_id=conversation_id,
                model=model_id,
            )
            yield format_sse_event(
                "error", {"detail": "Failed to save assistant response."}
            )
            return

        logger.info(
            "SSE stream completed",
            conversation_id=conversation_id,
            model=model_id,
            reply_chars=len(full_reply),
        )

        yield format_sse_event(
            "done",
            {
                "assistant_message": {
                    "id": str(assistant_message.id),
                    "role": assistant_message.role.value,
                    "content": assistant_message.content,
                    "model": assistant_message.model,
                    "created_at": assistant_message.created_at.isoformat(),
                },
                "conversation_title": conversation_title,
            },
        )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.patch("/{conversation_id}", response_model=ConversationListItem)
async def update_chat(
    conversation_id: str,
    payload: ConversationUpdate,
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    conversation = None
    try:
        if payload.title is not None:
            conversation = await chat_service.rename_conversation(
                db, conversation_id, current_user.id, payload.title
            )
            logger.info("Chat renamed", conversation_id=conversation_id)
        if payload.is_pinned is not None:
            conversation = await chat_service.set_conversation_pinned(
                db, conversation_id, current_user.id, payload.is_pinned
            )
            logger.info(
                "Chat pin updated",
                conversation_id=conversation_id,
                is_pinned=payload.is_pinned,
            )
    except chat_service.ChatError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    return conversation


@router.delete("/{conversation_id}", status_code=204)
async def delete_chat(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: DBConnection = Depends(get_db),
):
    try:
        await chat_service.soft_delete_conversation(
            db, conversation_id, current_user.id
        )
    except chat_service.ChatError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    logger.info("Chat deleted", conversation_id=conversation_id)
