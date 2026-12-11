import unittest
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, patch

import litellm

from app.services.llm_service import (
    DEFAULT_MODEL,
    LLMError,
    build_llm_messages,
    is_valid_model,
    stream_completion,
)


class _AsyncChunkIter:
    def __init__(self, chunks: list[Any]) -> None:
        self._iter = iter(chunks)

    def __aiter__(self):
        return self

    async def __anext__(self):
        try:
            return next(self._iter)
        except StopIteration as exc:
            raise StopAsyncIteration from exc


def _make_chunk(content: str | None) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[SimpleNamespace(delta=SimpleNamespace(content=content))]
    )


class TestLLMService(unittest.IsolatedAsyncioTestCase):
    def test_is_valid_model(self):
        self.assertTrue(is_valid_model(DEFAULT_MODEL))
        self.assertFalse(is_valid_model("unknown/not-in-catalog"))

    def test_build_llm_messages_does_not_mutate_history(self):
        history = [{"role": "user", "content": "Hi"}]
        built = build_llm_messages(history, system_prompt="Be concise.")

        self.assertEqual(len(history), 1)
        self.assertEqual(
            built,
            [
                {"role": "system", "content": "Be concise."},
                {"role": "user", "content": "Hi"},
            ],
        )

        # Empty system prompt leaves history unchanged
        self.assertEqual(build_llm_messages(history, system_prompt="   "), history)

        # Existing leading system message is not duplicated
        with_system = [{"role": "system", "content": "Custom"}, *history]
        self.assertEqual(
            build_llm_messages(with_system, system_prompt="Ignored"), with_system
        )

    async def test_stream_completion_yields_non_empty_deltas(self):
        chunks = [
            _make_chunk("Hello"),
            _make_chunk(None),
            _make_chunk(""),
            _make_chunk(" world"),
        ]
        mock_acompletion = AsyncMock(return_value=_AsyncChunkIter(chunks))

        with patch("app.services.llm_service.litellm.acompletion", mock_acompletion):
            received = [
                token
                async for token in stream_completion(
                    DEFAULT_MODEL,
                    [{"role": "user", "content": "Hi"}],
                    system_prompt="Be brief.",
                )
            ]

        self.assertEqual(received, ["Hello", " world"])
        mock_acompletion.assert_awaited_once()

    async def test_stream_completion_maps_provider_errors_to_safe_llm_error(self):
        errors = [
            (
                litellm.exceptions.RateLimitError(
                    message="rate limit", llm_provider="openrouter", model=DEFAULT_MODEL
                ),
                "rate-limiting",
            ),
            (
                litellm.exceptions.ContextWindowExceededError(
                    message="too long", model=DEFAULT_MODEL, llm_provider="openrouter"
                ),
                "too long",
            ),
            (
                litellm.exceptions.AuthenticationError(
                    message="bad key", llm_provider="openrouter", model=DEFAULT_MODEL
                ),
                "API key",
            ),
            (
                litellm.exceptions.APIConnectionError(
                    message="conn err", llm_provider="openrouter", model=DEFAULT_MODEL
                ),
                "Couldn't reach",
            ),
            (RuntimeError("unexpected"), "Something went wrong"),
        ]

        for exc, expected_fragment in errors:
            with patch(
                "app.services.llm_service.litellm.acompletion",
                AsyncMock(side_effect=exc),
            ):
                with self.assertRaises(LLMError) as ctx:
                    async for _ in stream_completion(
                        DEFAULT_MODEL, [{"role": "user", "content": "Hi"}]
                    ):
                        pass
                self.assertIn(expected_fragment, ctx.exception.message)


if __name__ == "__main__":
    unittest.main()
