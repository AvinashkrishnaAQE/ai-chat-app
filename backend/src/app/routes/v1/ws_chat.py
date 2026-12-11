import asyncio
import json
import uuid

import structlog
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.config import settings
from app.db import acquire_connection
from app.logger import get_logger
from app.models.user import User
from app.services import chat_service
from app.services.llm_service import (
    DEFAULT_MODEL,
    LLMError,
    is_valid_model,
    stream_completion,
)
from app.utils.security import decode_access_token

router = APIRouter()
logger = get_logger(__name__)

AUTH_TIMEOUT_SECONDS = 10

_USER_BY_ID_SQL = """
SELECT id, email, hashed_password, full_name, role, is_active, created_at, updated_at
FROM users
WHERE id = $1
"""


@router.websocket("/ws/chats/{conversation_id}")
async def chat_websocket(websocket: WebSocket, conversation_id: str):
    origin = websocket.headers.get("origin")
    if origin != settings.FRONTEND_ORIGIN:
        logger.warning(
            "WebSocket origin rejected", origin=origin, conversation_id=conversation_id
        )
        await websocket.close(code=4008, reason="Origin not allowed")
        return

    await websocket.accept()

    try:
        auth_payload = await asyncio.wait_for(
            websocket.receive_json(), timeout=AUTH_TIMEOUT_SECONDS
        )
    except asyncio.TimeoutError:
        logger.warning("WebSocket auth timed out", conversation_id=conversation_id)
        await websocket.close(code=4001, reason="Authentication timeout")
        return
    except (json.JSONDecodeError, ValueError):
        logger.warning(
            "WebSocket invalid auth payload", conversation_id=conversation_id
        )
        await websocket.close(code=4002, reason="Invalid authentication payload")
        return

    if auth_payload.get("type") != "auth" or "token" not in auth_payload:
        logger.warning(
            "WebSocket invalid auth payload", conversation_id=conversation_id
        )
        await websocket.close(code=4002, reason="Invalid authentication payload")
        return

    token_payload = decode_access_token(auth_payload["token"])
    if token_payload is None:
        logger.warning(
            "WebSocket invalid or expired token", conversation_id=conversation_id
        )
        await websocket.close(code=4003, reason="Invalid or expired token")
        return

    try:
        user_id = uuid.UUID(str(token_payload["sub"]))
    except (KeyError, ValueError, TypeError):
        logger.warning(
            "WebSocket malformed token subject", conversation_id=conversation_id
        )
        await websocket.close(code=4003, reason="Invalid or expired token")
        return

    async with acquire_connection() as db:
        try:
            row = await db.fetchrow(_USER_BY_ID_SQL, user_id)
            user = User.from_row(row) if row is not None else None
            if user is None or not user.is_active:
                logger.warning(
                    "WebSocket user unavailable", conversation_id=conversation_id
                )
                await websocket.close(code=4003, reason="Unauthorized")
                return

            structlog.contextvars.bind_contextvars(
                user_id=str(user.id), conversation_id=conversation_id
            )

            try:
                await chat_service.get_owned_conversation(db, conversation_id, user.id)
            except chat_service.ChatError:
                logger.warning("WebSocket conversation not found")
                await websocket.close(code=4004, reason="Conversation not found")
                return

            logger.info("WebSocket connected")
            await websocket.send_json({"type": "auth_ok"})

            while True:
                try:
                    data = await websocket.receive_json()
                except (json.JSONDecodeError, ValueError):
                    await websocket.send_json(
                        {"type": "error", "detail": "Invalid message format"}
                    )
                    continue

                if data.get("type") != "message" or not data.get("content", "").strip():
                    await websocket.send_json(
                        {"type": "error", "detail": "Invalid message payload"}
                    )
                    continue

                content = data["content"].strip()
                model_id = data.get("model") or DEFAULT_MODEL
                if not is_valid_model(model_id):
                    await websocket.send_json(
                        {"type": "error", "detail": f"Unknown model: {model_id}"}
                    )
                    continue

                try:
                    _, is_first = await chat_service.create_user_message(
                        db, conversation_id, user.id, content
                    )
                except chat_service.ChatError as e:
                    await websocket.send_json({"type": "error", "detail": e.message})
                    continue

                history = await chat_service.get_message_history(db, conversation_id)

                full_reply = ""
                stream_failed = False
                try:
                    async for chunk in stream_completion(model_id, history):
                        full_reply += chunk
                        await websocket.send_json({"type": "token", "content": chunk})
                except LLMError as e:
                    stream_failed = True
                    await websocket.send_json({"type": "error", "detail": e.message})

                if stream_failed:
                    # Don't save a partial/empty assistant message on failure — the
                    # user's message is already persisted; nothing else to commit here.
                    continue

                assistant_message, conversation_title = (
                    await chat_service.save_assistant_message(
                        db, conversation_id, full_reply, model_id, is_first, content
                    )
                )

                await websocket.send_json(
                    {
                        "type": "done",
                        "assistant_message": {
                            "id": str(assistant_message.id),
                            "role": assistant_message.role.value,
                            "content": assistant_message.content,
                            "model": assistant_message.model,
                            "created_at": assistant_message.created_at.isoformat(),
                        },
                        "conversation_title": conversation_title,
                    }
                )

        except WebSocketDisconnect:
            logger.info("WebSocket disconnected")
