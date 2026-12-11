import logging
import sys
import time
import uuid
from typing import Any

import structlog
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from structlog.dev import (
    Column,
    ConsoleRenderer,
    KeyValueColumnFormatter,
    LogLevelColumnFormatter,
)


def _resolve_log_level(log_level: str) -> int:
    level = logging.getLevelName(log_level.upper())
    return level if isinstance(level, int) else logging.INFO


def _should_use_json(environment: str, log_format: str) -> bool:
    fmt = log_format.strip().lower()
    if fmt == "json":
        return True
    if fmt == "console":
        return False
    return environment.strip().lower() != "development"


def _build_console_renderer(colors: bool) -> ConsoleRenderer:
    dim = "\033[2m" if colors else ""
    cyan = "\033[36m" if colors else ""
    magenta = "\033[35m" if colors else ""
    bold = "\033[1m" if colors else ""
    reset = "\033[0m" if colors else ""
    level_styles = ConsoleRenderer.get_default_level_styles(colors=colors)

    columns = [
        Column(
            "timestamp",
            KeyValueColumnFormatter(
                key_style=None,
                value_style=dim,
                reset_style=reset,
                value_repr=str,
            ),
        ),
        Column(
            "level",
            LogLevelColumnFormatter(
                level_styles=level_styles,
                reset_style=reset,
                width=7,
            ),
        ),
        Column(
            "logger",
            KeyValueColumnFormatter(
                key_style=None,
                value_style=cyan,
                reset_style=reset,
                value_repr=lambda v: f"[{v}]",
                width=15,
            ),
        ),
        Column(
            "event",
            KeyValueColumnFormatter(
                key_style=None,
                value_style=bold,
                reset_style=reset,
                value_repr=str,
            ),
        ),
        Column(
            "",
            KeyValueColumnFormatter(
                key_style=cyan,
                value_style=magenta,
                reset_style=reset,
                value_repr=str,
            ),
        ),
    ]
    return ConsoleRenderer(sort_keys=False, columns=columns)


def configure_logging(
    log_level: str = "INFO",
    environment: str = "development",
    log_format: str = "auto",
) -> None:
    """Configure structlog and route stdlib/uvicorn logs through the same pipeline."""
    level = _resolve_log_level(log_level)
    use_json = _should_use_json(environment, log_format)

    timestamper = (
        structlog.processors.TimeStamper(fmt="iso", utc=True)
        if use_json
        else structlog.processors.TimeStamper(fmt="%H:%M:%S", utc=False)
    )

    shared_processors: list[structlog.types.Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.PositionalArgumentsFormatter(),
        timestamper,
        structlog.processors.StackInfoRenderer(),
        structlog.processors.UnicodeDecoder(),
    ]

    structlog.configure(
        processors=[
            *shared_processors,
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

    renderer: structlog.types.Processor = (
        structlog.processors.JSONRenderer()
        if use_json
        else _build_console_renderer(colors=sys.stdout.isatty())
    )

    formatter_processors: list[structlog.types.Processor] = [
        structlog.stdlib.ProcessorFormatter.remove_processors_meta,
    ]
    if use_json:
        formatter_processors.append(structlog.processors.format_exc_info)
    formatter_processors.append(renderer)

    formatter = structlog.stdlib.ProcessorFormatter(
        foreign_pre_chain=shared_processors,
        processors=formatter_processors,
    )

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)

    root_logger = logging.getLogger()
    root_logger.handlers.clear()
    root_logger.addHandler(handler)
    root_logger.setLevel(level)

    # Route uvicorn startup/error logs through structlog and silence duplicate access logs.
    for logger_name in ("uvicorn", "uvicorn.error"):
        uv_logger = logging.getLogger(logger_name)
        uv_logger.handlers.clear()
        uv_logger.propagate = True
        uv_logger.setLevel(level)

    access_logger = logging.getLogger("uvicorn.access")
    access_logger.handlers.clear()
    access_logger.propagate = False
    access_logger.disabled = True


def get_logger(name: str | None = None) -> structlog.stdlib.BoundLogger:
    """Return a bound structlog logger."""
    return structlog.get_logger(name)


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
        incoming_request_id = headers.get(b"x-request-id", b"").decode("latin-1").strip()
        request_id = incoming_request_id[:64] if incoming_request_id else uuid.uuid4().hex[:8]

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
