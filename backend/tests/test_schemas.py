import unittest

from pydantic import ValidationError

from app.schemas.auth import UserCreate
from app.schemas.chat import MessageCreate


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


if __name__ == "__main__":
    unittest.main()
