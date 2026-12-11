import io
import json
import logging
import sys
from typing import Any

import structlog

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


def resolve_log_level(log_level: str) -> int:
    """Resolve a case-insensitive log level string, falling back to INFO."""
    level = logging.getLevelName(log_level.upper())
    return level if isinstance(level, int) else logging.INFO


def should_use_json(environment: str, log_format: str) -> bool:
    """Determine whether logs should be emitted as JSON instead of pretty console output."""
    fmt = log_format.strip().lower()
    if fmt == "json":
        return True
    if fmt == "console":
        return False
    return environment.strip().lower() != "development"


def format_log_value(value: Any) -> str:
    """Serialize structured log field values cleanly for console output."""
    if isinstance(value, (str, int, float, bool)) or value is None:
        return json.dumps(value)
    return str(value)


class PinoPrettyRenderer:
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
            v = format_log_value(value)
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
