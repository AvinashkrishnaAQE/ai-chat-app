import logging
import unittest

import structlog
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.logger import (
    PinoPrettyRenderer,
    RequestLoggingMiddleware,
    configure_logging,
    get_logger,
)
from app.logger.formatter import format_log_value, resolve_log_level, should_use_json


class TestLogger(unittest.TestCase):
    def test_resolve_log_level(self):
        self.assertEqual(resolve_log_level("debug"), logging.DEBUG)
        self.assertEqual(resolve_log_level("WARNING"), logging.WARNING)
        self.assertEqual(resolve_log_level("nonexistent"), logging.INFO)

    def test_should_use_json(self):
        self.assertTrue(should_use_json("development", "json"))
        self.assertFalse(should_use_json("production", "console"))
        self.assertFalse(should_use_json("development", "auto"))
        self.assertTrue(should_use_json("production", "auto"))

    def test_format_log_value(self):
        self.assertEqual(format_log_value("hello"), '"hello"')
        self.assertEqual(format_log_value(42), "42")
        self.assertEqual(format_log_value(True), "true")
        self.assertEqual(format_log_value(None), "null")

    def test_pino_pretty_renderer_formats_http_and_skips_none(self):
        renderer = PinoPrettyRenderer(colors=False)
        rendered = renderer(
            None,
            "info",
            {
                "timestamp": "12:00:00",
                "level": "info",
                "logger": "app.http",
                "event": "GET /health",
                "status": 200,
                "duration_ms": 1.25,
                "request_id": "abc123",
                "optional_empty": None,
            },
        )
        self.assertIn(
            "[12:00:00] INFO  (app.http): GET /health -> 200 (1.25ms)", rendered
        )
        self.assertIn('request_id: "abc123"', rendered)
        self.assertNotIn("optional_empty", rendered)

    def test_configure_logging_and_get_logger(self):
        configure_logging(
            log_level="DEBUG", environment="production", log_format="json"
        )
        self.assertEqual(logging.getLogger().level, logging.DEBUG)
        self.assertTrue(logging.getLogger("uvicorn.access").disabled)
        self.assertIsNotNone(get_logger("tests.logger"))

        # Restore quiet INFO default for subsequent tests
        configure_logging(
            log_level="WARNING", environment="development", log_format="console"
        )

    def test_request_logging_middleware_propagates_and_generates_request_id(self):
        mini_app = FastAPI()
        mini_app.add_middleware(RequestLoggingMiddleware)

        @mini_app.get("/ping")
        def ping():
            return {"ok": True}

        @mini_app.get("/boom")
        def boom():
            raise RuntimeError("boom")

        client = TestClient(mini_app, raise_server_exceptions=False)

        r_gen = client.get("/ping")
        self.assertEqual(r_gen.status_code, 200)
        self.assertIn("x-request-id", r_gen.headers)
        self.assertTrue(len(r_gen.headers["x-request-id"]) > 0)

        r_custom = client.get("/ping", headers={"X-Request-ID": "trace-42"})
        self.assertEqual(r_custom.headers.get("x-request-id"), "trace-42")

        r_err = client.get("/boom")
        self.assertEqual(r_err.status_code, 500)
        self.assertEqual(structlog.contextvars.get_contextvars(), {})


if __name__ == "__main__":
    unittest.main()
