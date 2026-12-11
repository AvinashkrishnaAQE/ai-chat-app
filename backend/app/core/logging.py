import io
import json
import logging
import sys
import time
import uuid
from typing import Any

import structlog
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_RESET = "\033[0m"
_BOLD = "\033[1m"
_DIM = "\033[90m"
_CYAN = "\033[36m"
_GREEN = "\033[32m"
_YELLOW = "\033[33m"
_RED = "\033[31m"
_BLUE = "\033[34m"
_BOLD_RED = "\033[1;31m"

_LEVEL_LABELS: dict[str, tuple[str, str]] = {
    "debug": ("DEBUG", _BLUE),
    "info": ("INFO ", _GREEN),
    "warning": ("WARN ", _YELLOW),
    "error": ("ERROR", _RED),
    "critical": ("FATAL", _BOLD_RED),
}

_LOGGER_ALIASES: dict[str, str] = {
    "uvicorn.error": "uvicorn",
}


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


def _format_value(value: Any) -> str:
    if isinstance(value, str):
        return json.dumps(value)
    if isinstance(value, (int, float, bool)) or value is None:
        return json.dumps(value)
    return str(value)


class _PinoPrettyRenderer:
    """Render structlog event dicts in a clean pino-pretty style for local development."""

    def __init__(self, colors: bool) -> None:
        self.colors = colors

    def _c(self, text: str, color: str) -> str:
        if not self.colors or not color:
            return text
        return f"{color}{text}{_RESET}"

    def _status_color(self, status: int) -> str:
        if status >= 500:
            return _RED
        if status >= 400:
            return _YELLOW
        if status >= 300:
            return _CYAN
        return _GREEN

    def __call__(
        self,
        _logger: Any,
        _method_name: str,
        event_dict: structlog.types.EventDict,
    ) -> str:
        data = dict(event_dict)
        timestamp = data.pop("timestamp", "")
        level_raw = str(data.pop("level", "info")).lower()
        logger_name = str(data.pop("logger", "app"))
        logger_name = _LOGGER_ALIASES.get(logger_name, logger_name)
        event = str(data.pop("event", ""))
        exc_info = data.pop("exc_info", None)
        exception = data.pop("exception", None)
        stack = data.pop("stack", None)

        level_label, level_color = _LEVEL_LABELS.get(
            level_raw, (level_raw.upper().ljust(5)[:5], "")
        )

        # Render HTTP status and latency inline on the header line like pino-http.
        http_suffix = ""
        if logger_name == "app.http" and "status" in data:
            status = data.pop("status")
            duration_ms = data.pop("duration_ms", None)
            status_str = self._c(str(status), self._status_color(int(status)))
            if duration_ms is not None:
                http_suffix = f" {self._c('->', _DIM)} {status_str} {self._c(f'({duration_ms}ms)', _DIM)}"
            else:
                http_suffix = f" {self._c('->', _DIM)} {status_str}"

        ts_part = self._c(f"[{timestamp}]", _DIM) if timestamp else ""
        lvl_part = self._c(level_label, level_color)
        name_part = self._c(f"({logger_name})", _CYAN)
        msg_part = self._c(event, _BOLD)

        header = f"{ts_part} {lvl_part} {name_part}: {msg_part}{http_suffix}".lstrip()
        lines = [header]

        for key, value in data.items():
            if value is None:
                continue
            k = self._c(key, _DIM)
            v = _format_value(value)
            lines.append(f"    {k}: {v}")

        if stack:
            lines.append(str(stack))

        if exc_info is True:
            exc_info = sys.exc_info()
        elif isinstance(exc_info, BaseException):
            exc_info = (type(exc_info), exc_info, exc_info.__traceback__)

        if isinstance(exc_info, tuple) and exc_info[0] is not None:
            buf = io.StringIO()
            structlog.dev.plain_traceback(buf, exc_info)
            tb = buf.getvalue().rstrip()
            if tb:
                lines.append(self._c(tb, _RED))
        elif exception:
            lines.append(self._c(str(exception).rstrip(), _RED))

        return "\n".join(lines)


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
        else _PinoPrettyRenderer(colors=sys.stdout.isatty())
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

    # Route noisy third-party loggers cleanly without raw duplicate handlers.
    for noisy_name in ("LiteLLM", "litellm", "watchfiles"):
        noisy_logger = logging.getLogger(noisy_name)
        noisy_logger.handlers.clear()
        noisy_logger.propagate = True
        noisy_logger.setLevel(max(level, logging.WARNING))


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
