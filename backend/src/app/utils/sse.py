import json
from typing import Any


def format_sse_event(event: str, data: dict[str, Any]) -> str:
    """Serialize a named Server-Sent Event frame with a JSON payload."""
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"
