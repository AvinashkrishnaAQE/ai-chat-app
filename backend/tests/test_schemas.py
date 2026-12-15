import unittest

from pydantic import ValidationError

from app.schemas.auth import UserCreate
from app.schemas.chat import (
    ConversationBulkDelete,
    ConversationUpdate,
    MessageCreate,
)


class TestSchemas(unittest.TestCase):
    def test_user_create_password_bounds(self):
        user = UserCreate(
            email="user@example.com", password="password123", full_name="Alice"
        )
        self.assertEqual(user.email, "user@example.com")

        with self.assertRaises(ValidationError):
            UserCreate(email="user@example.com", password="short")

        with self.assertRaises(ValidationError):
            UserCreate(email="user@example.com", password="x" * 73)

    def test_message_create_strips_and_rejects_whitespace(self):
        msg = MessageCreate(content="  hello world  ")
        self.assertEqual(msg.content, "hello world")

        with self.assertRaises(ValidationError):
            MessageCreate(content="   \n\t  ")

    def test_conversation_update_and_bulk_delete_schemas(self):
        update = ConversationUpdate(title="  Project Roadmap  ")
        self.assertEqual(update.title, "Project Roadmap")

        with self.assertRaises(ValidationError):
            ConversationUpdate(title="   \n  ")

        with self.assertRaises(ValidationError):
            ConversationUpdate(title="x" * 256)

        with self.assertRaises(ValidationError):
            ConversationUpdate()

        pin_update = ConversationUpdate(is_pinned=True)
        self.assertTrue(pin_update.is_pinned)
        self.assertIsNone(pin_update.title)

        with self.assertRaises(ValidationError):
            ConversationBulkDelete(ids=[])


if __name__ == "__main__":
    unittest.main()
