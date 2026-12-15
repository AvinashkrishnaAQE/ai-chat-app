import json
import unittest
from contextlib import asynccontextmanager
from typing import override
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.db.pool import get_db
from app.main import create_app
from app.routes.v1 import chats as chats_route
from app.services.llm_service import DEFAULT_MODEL, LLMError
from tests.db_helpers import create_test_db


class TestAPIRoutes(unittest.TestCase):
    @override
    def setUp(self):
        self.db = create_test_db()
        self.app = create_app()

        async def override_get_db():
            yield self.db

        @asynccontextmanager
        async def override_acquire_connection():
            yield self.db

        self.app.dependency_overrides[get_db] = override_get_db
        self.acquire_patcher = patch.object(
            chats_route, "acquire_connection", override_acquire_connection
        )
        self.acquire_patcher.start()
        self.client = TestClient(self.app)

    @override
    def tearDown(self):
        self.acquire_patcher.stop()
        self.app.dependency_overrides.clear()
        self.db.close()

    def _register(
        self, email: str = "user@example.com", password: str = "password123"
    ) -> str:
        resp = self.client.post(
            "/api/v1/auth/register",
            json={"email": email, "password": password, "full_name": "Test User"},
        )
        self.assertEqual(resp.status_code, 201)
        return resp.json()["access_token"]

    def test_health_check(self):
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})

    def test_auth_register_login_me_refresh_and_logout(self):
        # Unauthenticated /me returns 401
        self.assertEqual(self.client.get("/api/v1/auth/me").status_code, 401)

        reg = self.client.post(
            "/api/v1/auth/register",
            json={
                "email": "alex@example.com",
                "password": "password123",
                "full_name": "Alex",
            },
        )
        self.assertEqual(reg.status_code, 201)
        reg_body = reg.json()
        self.assertIn("access_token", reg_body)
        self.assertEqual(reg_body["user"]["email"], "alex@example.com")
        self.assertIn("refresh_token", reg.cookies)

        # Duplicate email fails with 409
        dup = self.client.post(
            "/api/v1/auth/register",
            json={"email": "alex@example.com", "password": "password123"},
        )
        self.assertEqual(dup.status_code, 409)

        # Login with bad password fails with 401
        bad_login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "alex@example.com", "password": "wrongpassword"},
        )
        self.assertEqual(bad_login.status_code, 401)

        # Valid login issues token & cookie
        login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "alex@example.com", "password": "password123"},
        )
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]

        me = self.client.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
        )
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["email"], "alex@example.com")

        # Refresh uses cookie
        refreshed = self.client.post("/api/v1/auth/refresh")
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn("access_token", refreshed.json())

        # Logout revokes session and refresh afterwards fails
        logout = self.client.post("/api/v1/auth/logout")
        self.assertEqual(logout.status_code, 204)
        after_logout = self.client.post("/api/v1/auth/refresh")
        self.assertEqual(after_logout.status_code, 401)

    def test_chat_crud_and_isolation(self):
        models_resp = self.client.get("/api/v1/chats/models")
        self.assertEqual(models_resp.status_code, 200)
        self.assertTrue(any(m["id"] == DEFAULT_MODEL for m in models_resp.json()))

        token_a = self._register("a@example.com")
        token_b = self._register("b@example.com")
        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # Unknown model rejected
        bad_create = self.client.post(
            "/api/v1/chats", json={"model": "invalid/model"}, headers=headers_a
        )
        self.assertEqual(bad_create.status_code, 400)

        created = self.client.post("/api/v1/chats", json={}, headers=headers_a)
        self.assertEqual(created.status_code, 201)
        conv_id = created.json()["id"]
        self.assertEqual(created.json()["model"], DEFAULT_MODEL)

        listing = self.client.get("/api/v1/chats", headers=headers_a)
        self.assertEqual(listing.status_code, 200)
        self.assertEqual([c["id"] for c in listing.json()], [conv_id])

        # Cross-user access denied (404)
        self.assertEqual(
            self.client.get(f"/api/v1/chats/{conv_id}", headers=headers_b).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/v1/chats/{conv_id}", headers=headers_b
            ).status_code,
            404,
        )

        # Invalid UUID returns 404 instead of 500
        self.assertEqual(
            self.client.get("/api/v1/chats/not-a-uuid", headers=headers_a).status_code,
            404,
        )

        deleted = self.client.delete(f"/api/v1/chats/{conv_id}", headers=headers_a)
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(self.client.get("/api/v1/chats", headers=headers_a).json(), [])

    def test_chat_rename_and_bulk_delete_routes(self):
        token_a = self._register("rename_a@example.com")
        token_b = self._register("rename_b@example.com")
        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        c1 = self.client.post("/api/v1/chats", json={}, headers=headers_a).json()["id"]
        c2 = self.client.post("/api/v1/chats", json={}, headers=headers_a).json()["id"]
        c3 = self.client.post("/api/v1/chats", json={}, headers=headers_a).json()["id"]
        other = self.client.post("/api/v1/chats", json={}, headers=headers_b).json()["id"]

        # Rename succeeds for owner and strips whitespace
        renamed = self.client.patch(
            f"/api/v1/chats/{c1}",
            json={"title": "  Architecture Notes  "},
            headers=headers_a,
        )
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.json()["title"], "Architecture Notes")

        # Blank title rejected with 422; cross-user rename rejected with 404
        self.assertEqual(
            self.client.patch(
                f"/api/v1/chats/{c1}", json={"title": "   "}, headers=headers_a
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/v1/chats/{c1}", json={"title": "Stolen"}, headers=headers_b
            ).status_code,
            404,
        )

        # Empty bulk delete rejected with 422
        self.assertEqual(
            self.client.post(
                "/api/v1/chats/bulk-delete", json={"ids": []}, headers=headers_a
            ).status_code,
            422,
        )

        # Bulk delete removes only User A's targeted chats
        bulk_resp = self.client.post(
            "/api/v1/chats/bulk-delete",
            json={"ids": [c1, c2, other]},
            headers=headers_a,
        )
        self.assertEqual(bulk_resp.status_code, 200)
        bulk_body = bulk_resp.json()
        self.assertEqual(bulk_body["deleted_count"], 2)
        self.assertEqual(set(bulk_body["deleted_ids"]), {c1, c2})

        listing_a = self.client.get("/api/v1/chats", headers=headers_a).json()
        self.assertEqual([c["id"] for c in listing_a], [c3])
        listing_b = self.client.get("/api/v1/chats", headers=headers_b).json()
        self.assertEqual([c["id"] for c in listing_b], [other])

    def test_chat_pin_and_unpin_routes(self):
        token_a = self._register("pin_a@example.com")
        token_b = self._register("pin_b@example.com")
        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        older = self.client.post("/api/v1/chats", json={}, headers=headers_a).json()["id"]
        newer = self.client.post("/api/v1/chats", json={}, headers=headers_a).json()["id"]

        # Pinning the older chat moves it to the top of GET /chats
        pin_resp = self.client.patch(
            f"/api/v1/chats/{older}", json={"is_pinned": True}, headers=headers_a
        )
        self.assertEqual(pin_resp.status_code, 200)
        self.assertTrue(pin_resp.json()["is_pinned"])
        self.assertIsNotNone(pin_resp.json()["pinned_at"])

        listed = self.client.get("/api/v1/chats", headers=headers_a).json()
        self.assertEqual([c["id"] for c in listed], [older, newer])

        # Detail includes pin state
        detail = self.client.get(f"/api/v1/chats/{older}", headers=headers_a).json()
        self.assertTrue(detail["is_pinned"])

        # Cross-user pin rejected and empty PATCH rejected
        self.assertEqual(
            self.client.patch(
                f"/api/v1/chats/{older}", json={"is_pinned": False}, headers=headers_b
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/v1/chats/{older}", json={}, headers=headers_a
            ).status_code,
            422,
        )

        # Unpinning returns it to chronological order
        unpin_resp = self.client.patch(
            f"/api/v1/chats/{older}", json={"is_pinned": False}, headers=headers_a
        )
        self.assertEqual(unpin_resp.status_code, 200)
        self.assertFalse(unpin_resp.json()["is_pinned"])
        self.assertIsNone(unpin_resp.json()["pinned_at"])

        listed_after = self.client.get("/api/v1/chats", headers=headers_a).json()
        self.assertEqual([c["id"] for c in listed_after], [newer, older])

    def test_send_message_sse_stream_and_error_handling(self):
        token = self._register("stream@example.com")
        headers = {"Authorization": f"Bearer {token}"}
        conv_id = self.client.post("/api/v1/chats", json={}, headers=headers).json()[
            "id"
        ]

        async def fake_stream_ok(_model_id, _history):
            yield "Hello "
            yield "from MaDMinD"

        with patch.object(chats_route, "stream_completion", side_effect=fake_stream_ok):
            resp = self.client.post(
                f"/api/v1/chats/{conv_id}/messages",
                json={"content": "Say hello"},
                headers=headers,
            )

        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.headers["content-type"].startswith("text/event-stream"))
        body = resp.text
        self.assertIn("event: token", body)
        self.assertIn('"content": "Hello "', body)
        self.assertIn("event: done", body)
        self.assertIn('"conversation_title": "Say hello"', body)

        # Messages persisted in DB
        detail = self.client.get(f"/api/v1/chats/{conv_id}", headers=headers).json()
        self.assertEqual(detail["title"], "Say hello")
        self.assertEqual(len(detail["messages"]), 2)
        self.assertEqual(detail["messages"][0]["content"], "Say hello")
        self.assertEqual(detail["messages"][1]["content"], "Hello from MaDMinD")

        # Streaming failure yields SSE error event without crashing
        async def fake_stream_fail(_model_id, _history):
            raise LLMError("Provider unavailable")
            yield  # pragma: no cover

        with patch.object(
            chats_route, "stream_completion", side_effect=fake_stream_fail
        ):
            err_resp = self.client.post(
                f"/api/v1/chats/{conv_id}/messages",
                json={"content": "Trigger error"},
                headers=headers,
            )

        self.assertEqual(err_resp.status_code, 200)
        self.assertIn("event: error", err_resp.text)
        last_data = [
            line for line in err_resp.text.splitlines() if line.startswith("data: ")
        ][-1].removeprefix("data: ")
        self.assertEqual(json.loads(last_data), {"detail": "Provider unavailable"})

        # Validation: blank message returns 422 and unknown model returns 400
        self.assertEqual(
            self.client.post(
                f"/api/v1/chats/{conv_id}/messages",
                json={"content": "   "},
                headers=headers,
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/chats/{conv_id}/messages",
                json={"content": "Hello", "model": "unknown/model"},
                headers=headers,
            ).status_code,
            400,
        )

    def test_ws_chat_module_imports_cleanly(self):
        from app.routes.v1 import ws_chat

        self.assertTrue(
            any(
                getattr(route, "path", None) == "/ws/chats/{conversation_id}"
                for route in ws_chat.router.routes
            )
        )


if __name__ == "__main__":
    unittest.main()
