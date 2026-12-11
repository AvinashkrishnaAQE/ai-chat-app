import os
from collections.abc import AsyncGenerator

import litellm

from app.config import settings
from app.logger import get_logger

os.environ["OPENROUTER_API_KEY"] = settings.OPENROUTER_API_KEY
logger = get_logger(__name__)

# Curated subset — verify against https://openrouter.ai/models if any of these
# 404, and swap the slug. This list is just data, not architecture.
MODEL_CATALOG = [
    {"id": "openai/gpt-6-luna", "label": "openai/gpt-6-luna"},
    # {"id": "anthropic/claude-3.5-sonnet", "label": "Claude 3.5 Sonnet"},
    # {"id": "openai/gpt-4o", "label": "GPT-4o"},
    # {"id": "openai/gpt-4o-mini", "label": "GPT-4o Mini"},
    # {"id": "meta-llama/llama-3.1-70b-instruct", "label": "Llama 3.1 70B"},
    # {"id": "google/gemini-pro-1.5", "label": "Gemini 1.5 Pro"},
    # {"id": "meta/muse-ember-1.1:free", "label": "Muse Ember 1.1 (Free)"},
]

DEFAULT_MODEL = MODEL_CATALOG[0]["id"]

_VALID_MODEL_IDS = {m["id"] for m in MODEL_CATALOG}


def is_valid_model(model_id: str) -> bool:
    """Return True when `model_id` is present in the curated catalog."""
    return model_id in _VALID_MODEL_IDS


class LLMError(Exception):
    """Raised with a message safe to show the end user."""

    def __init__(self, message: str):
        self.message = message


def build_llm_messages(
    conversation_history: list[dict[str, str]], system_prompt: str | None = None
) -> list[dict[str, str]]:
    """Prepend the configured system prompt without mutating the caller's history."""
    prompt = (
        settings.SYSTEM_PROMPT if system_prompt is None else system_prompt
    ).strip()
    if not prompt or (
        conversation_history and conversation_history[0].get("role") == "system"
    ):
        return list(conversation_history)
    return [{"role": "system", "content": prompt}, *conversation_history]


async def stream_completion(
    model_id: str,
    conversation_history: list[dict[str, str]],
    system_prompt: str | None = None,
) -> AsyncGenerator[str, None]:
    """Stream text deltas from OpenRouter via LiteLLM for the given conversation history."""
    messages = build_llm_messages(conversation_history, system_prompt=system_prompt)
    logger.info("LLM completion started", model=model_id, message_count=len(messages))
    try:
        response = await litellm.acompletion(
            model=f"openrouter/{model_id}",
            messages=messages,
            stream=True,
            max_tokens=2048,
        )
        async for chunk in response:
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta

    except litellm.exceptions.RateLimitError:
        logger.warning("LLM rate limited", model=model_id)
        raise LLMError(
            "The model provider is rate-limiting requests right now. Please try again shortly."
        )
    except litellm.exceptions.ContextWindowExceededError:
        logger.warning(
            "LLM context window exceeded", model=model_id, message_count=len(messages)
        )
        raise LLMError(
            "This conversation is too long for the selected model. Try starting a new chat."
        )
    except litellm.exceptions.AuthenticationError:
        logger.error("LLM authentication failed", model=model_id)
        raise LLMError(
            "Server misconfiguration: the LLM provider rejected the API key."
        )
    except litellm.exceptions.APIConnectionError:
        logger.warning("LLM connection failed", model=model_id)
        raise LLMError("Couldn't reach the model provider. Please try again.")
    except Exception:
        logger.exception("LLM completion failed", model=model_id)
        raise LLMError("Something went wrong generating a response. Please try again.")
