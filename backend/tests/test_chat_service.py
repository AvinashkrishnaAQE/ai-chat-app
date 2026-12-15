import unittest
from datetime import datetime, timedelta, timezone
from typing import override

from app.services import auth_service, chat_service
from app.services.chat_service import ChatError
from tests.db_helpers import create_test_db


class TestChatService(unittest.IsolatedAsyncioTestCase):
    @override
    async def asyncSetUp(self):
        self.db = create_test_db()
        self.user_a = await auth_service.register_user(
            self.db, "a@example.com", "strongpass1", "A"
        )
        self.user_b = await auth_service.register_user(
            self.db, "b@example.com", "strongpass1", "B"
        )

    @override
    def tearDown(self):
        self.db.close()

    async def test_conversation_lifecycle_and_ownership(self):
        c1 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        c2 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        other = await chat_service.create_conversation(
            self.db, self.user_b.id, model="openai/gpt-6-luna"
        )

        # Make c2 clearly newer than c1 for deterministic ordering
        await self.db.execute(
            "UPDATE conversations SET updated_at = $1 WHERE id = $2",
            datetime.now(timezone.utc) - timedelta(minutes=10),
            c1.id,
        )
        await self.db.execute(
            "UPDATE conversations SET updated_at = $1 WHERE id = $2",
            datetime.now(timezone.utc),
            c2.id,
        )

        chats = await chat_service.list_conversations(self.db, self.user_a.id)
        self.assertEqual([c.id for c in chats], [c2.id, c1.id])

        # User B cannot access User A's conversation
        with self.assertRaises(ChatError) as ctx:
            await chat_service.get_owned_conversation(self.db, c1.id, self.user_b.id)
        self.assertEqual(ctx.exception.status_code, 404)

        # Malformed UUID returns clean 404 ChatError
        with self.assertRaises(ChatError) as bad_id:
            await chat_service.get_owned_conversation(
                self.db, "not-a-uuid", self.user_a.id
            )
        self.assertEqual(bad_id.exception.status_code, 404)

        # Soft delete hides conversation from both get and list
        await chat_service.soft_delete_conversation(self.db, str(c1.id), self.user_a.id)
        remaining = await chat_service.list_conversations(self.db, self.user_a.id)
        self.assertEqual([c.id for c in remaining], [c2.id])
        self.assertEqual(other.user_id, self.user_b.id)

        with self.assertRaises(ChatError):
            await chat_service.get_owned_conversation(self.db, c1.id, self.user_a.id)

    async def test_messages_history_and_title_update(self):
        conv = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        long_prompt = (
            "Explain quantum computing in simple terms for a beginner student please"
        )

        u1, is_first_1 = await chat_service.create_user_message(
            self.db, conv.id, self.user_a.id, long_prompt
        )
        self.assertTrue(is_first_1)
        self.assertEqual(u1.content, long_prompt)

        a1, title_1 = await chat_service.save_assistant_message(
            self.db,
            str(conv.id),
            "Sure! Here is a simple overview.",
            "openai/gpt-6-luna",
            is_first_1,
            long_prompt,
        )
        self.assertEqual(title_1, long_prompt[:50])
        self.assertEqual(a1.role.value, "assistant")

        # Ensure strict ordering even when executed in sub-millisecond succession
        await self.db.execute(
            "UPDATE messages SET created_at = $1 WHERE id = $2",
            datetime.now(timezone.utc) - timedelta(seconds=10),
            u1.id,
        )
        await self.db.execute(
            "UPDATE messages SET created_at = $1 WHERE id = $2",
            datetime.now(timezone.utc) - timedelta(seconds=5),
            a1.id,
        )

        _, is_first_2 = await chat_service.create_user_message(
            self.db, conv.id, self.user_a.id, "Follow-up question"
        )
        self.assertFalse(is_first_2)
        _, title_2 = await chat_service.save_assistant_message(
            self.db,
            conv.id,
            "Here is the follow-up.",
            "openai/gpt-6-luna",
            is_first_2,
            "Follow-up question",
        )
        # Title stays locked after the first message
        self.assertEqual(title_2, long_prompt[:50])

        loaded = await chat_service.get_conversation_with_messages(
            self.db, conv.id, self.user_a.id
        )
        self.assertEqual(len(loaded.loaded_messages), 4)
        self.assertEqual(
            [m.role.value for m in loaded.loaded_messages],
            ["user", "assistant", "user", "assistant"],
        )

        trimmed = await chat_service.get_message_history(self.db, conv.id, limit=2)
        self.assertEqual(len(trimmed), 2)
        self.assertEqual(
            trimmed,
            [
                {"role": "user", "content": "Follow-up question"},
                {"role": "assistant", "content": "Here is the follow-up."},
            ],
        )

    async def test_rename_and_bulk_delete_conversations(self):
        c1 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        c2 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        c3 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        other = await chat_service.create_conversation(
            self.db, self.user_b.id, model="openai/gpt-6-luna"
        )

        # Rename updates title for owner only
        renamed = await chat_service.rename_conversation(
            self.db, c1.id, self.user_a.id, "  Sprint Planning  "
        )
        self.assertEqual(renamed.title, "Sprint Planning")

        with self.assertRaises(ChatError) as blank_err:
            await chat_service.rename_conversation(self.db, c1.id, self.user_a.id, "   ")
        self.assertEqual(blank_err.exception.status_code, 422)

        with self.assertRaises(ChatError) as cross_err:
            await chat_service.rename_conversation(
                self.db, c1.id, self.user_b.id, "Hijacked"
            )
        self.assertEqual(cross_err.exception.status_code, 404)

        # Bulk delete removes only owned conversations and deduplicates IDs
        deleted_ids = await chat_service.soft_delete_conversations(
            self.db, [c1.id, c2.id, c1.id, other.id], self.user_a.id
        )
        self.assertEqual(set(deleted_ids), {c1.id, c2.id})

        remaining_a = await chat_service.list_conversations(self.db, self.user_a.id)
        self.assertEqual([c.id for c in remaining_a], [c3.id])

        # User B's conversation was untouched
        remaining_b = await chat_service.list_conversations(self.db, self.user_b.id)
        self.assertEqual([c.id for c in remaining_b], [other.id])

        # Cannot rename soft-deleted conversation
        with self.assertRaises(ChatError) as deleted_err:
            await chat_service.rename_conversation(
                self.db, c1.id, self.user_a.id, "After delete"
            )
        self.assertEqual(deleted_err.exception.status_code, 404)

    async def test_pin_and_unpin_ordering(self):
        c1 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        c2 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )
        c3 = await chat_service.create_conversation(
            self.db, self.user_a.id, model="openai/gpt-6-luna"
        )

        # Make c3 newest and c1 oldest by updated_at
        now = datetime.now(timezone.utc)
        await self.db.execute(
            "UPDATE conversations SET updated_at = $1 WHERE id = $2",
            now - timedelta(minutes=20),
            c1.id,
        )
        await self.db.execute(
            "UPDATE conversations SET updated_at = $1 WHERE id = $2",
            now - timedelta(minutes=10),
            c2.id,
        )
        await self.db.execute(
            "UPDATE conversations SET updated_at = $1 WHERE id = $2",
            now,
            c3.id,
        )

        # Pinning c1 moves it to the very top above c3 and c2
        pinned_c1 = await chat_service.set_conversation_pinned(
            self.db, c1.id, self.user_a.id, True
        )
        self.assertTrue(pinned_c1.is_pinned)
        self.assertIsNotNone(pinned_c1.pinned_at)

        ordered = await chat_service.list_conversations(self.db, self.user_a.id)
        self.assertEqual([c.id for c in ordered], [c1.id, c3.id, c2.id])

        # Pinning c2 later puts c2 above c1 (most recently pinned first)
        await self.db.execute(
            "UPDATE conversations SET pinned_at = $1 WHERE id = $2",
            now - timedelta(minutes=5),
            c1.id,
        )
        await chat_service.set_conversation_pinned(self.db, c2.id, self.user_a.id, True)
        ordered_two_pinned = await chat_service.list_conversations(self.db, self.user_a.id)
        self.assertEqual([c.id for c in ordered_two_pinned], [c2.id, c1.id, c3.id])

        # Cross-user pin denied with 404
        with self.assertRaises(ChatError) as cross_err:
            await chat_service.set_conversation_pinned(
                self.db, c1.id, self.user_b.id, False
            )
        self.assertEqual(cross_err.exception.status_code, 404)

        # Unpinning restores chronological placement
        unpinned_c1 = await chat_service.set_conversation_pinned(
            self.db, c1.id, self.user_a.id, False
        )
        self.assertFalse(unpinned_c1.is_pinned)
        self.assertIsNone(unpinned_c1.pinned_at)
        ordered_after_unpin = await chat_service.list_conversations(
            self.db, self.user_a.id
        )
        self.assertEqual([c.id for c in ordered_after_unpin], [c2.id, c3.id, c1.id])


if __name__ == "__main__":
    unittest.main()
