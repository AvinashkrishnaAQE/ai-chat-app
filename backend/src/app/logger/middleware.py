import time
import uuid
from typing import Any

import structlog
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.logger.setup import get_logger


class RequestLoggingMiddleware:
    """Pure ASGI middleware for request-scoped structlog context and HTTP access logs."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app
        self.logger = get_logger("app.http")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return

        structlog.contextvars.clear_contextvars()
        headers = dict(scope.get("headers") or [])
        incoming_request_id = (
            headers.get(b"x-request-id", b"").decode("latin-1").strip()
        )
        request_id = (
            incoming_request_id[:64] if incoming_request_id else uuid.uuid4().hex[:8]
        )

        path = scope.get("path", "")
        bind_kwargs: dict[str, Any] = {"request_id": request_id}
        if scope["type"] == "websocket":
            bind_kwargs["path"] = path

        structlog.contextvars.bind_contextvars(**bind_kwargs)

        if scope["type"] == "websocket":
            try:
                await self.app(scope, receive, send)
            finally:
                structlog.contextvars.clear_contextvars()
            return

        method = scope.get("method", "")
        start_time = time.perf_counter()
        status_code = 500

        async def send_wrapper(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                raw_headers = list(message.get("headers") or [])
                if not any(k.lower() == b"x-request-id" for k, _ in raw_headers):
                    raw_headers.append((b"x-request-id", request_id.encode("latin-1")))
                message = {**message, "headers": raw_headers}
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        except Exception:
            duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
            client = scope.get("client")
            self.logger.exception(
                f"{method} {path} failed",
                status=500,
                duration_ms=duration_ms,
                client_ip=client[0] if client else None,
            )
            raise
        else:
            duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
            if status_code >= 500:
                log_fn = self.logger.error
            elif status_code >= 400:
                log_fn = self.logger.warning
            else:
                log_fn = self.logger.info
            log_fn(
                f"{method} {path}",
                status=status_code,
                duration_ms=duration_ms,
            )
        finally:
            structlog.contextvars.clear_contextvars()
