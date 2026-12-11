import unittest
from datetime import datetime, timedelta, timezone

from jose import jwt

from app.config import settings
from app.utils.security import (
    ALGORITHM,
    create_access_token,
    decode_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)


class TestSecurityUtils(unittest.TestCase):
    def test_password_hashing_and_verification(self):
        hashed_a = hash_password("correct-horse-battery")
        hashed_b = hash_password("correct-horse-battery")

        self.assertNotEqual(hashed_a, "correct-horse-battery")
        self.assertNotEqual(hashed_a, hashed_b)
        self.assertTrue(verify_password("correct-horse-battery", hashed_a))
        self.assertFalse(verify_password("wrong-password", hashed_a))

    def test_access_token_round_trip(self):
        token = create_access_token("user-123")
        payload = decode_access_token(token)

        self.assertIsNotNone(payload)
        assert payload is not None
        self.assertEqual(payload["sub"], "user-123")
        self.assertEqual(payload["type"], "access")

    def test_decode_access_token_rejects_tampered_wrong_type_and_expired(self):
        valid = create_access_token("user-123")
        self.assertIsNone(decode_access_token(f"{valid}tamper"))

        wrong_type = jwt.encode(
            {
                "sub": "user-123",
                "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
                "type": "refresh",
            },
            settings.SECRET_KEY,
            algorithm=ALGORITHM,
        )
        self.assertIsNone(decode_access_token(wrong_type))

        expired = jwt.encode(
            {
                "sub": "user-123",
                "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
                "type": "access",
            },
            settings.SECRET_KEY,
            algorithm=ALGORITHM,
        )
        self.assertIsNone(decode_access_token(expired))

    def test_refresh_token_generation_and_hashing(self):
        raw_1, hash_1, exp_1 = generate_refresh_token()
        raw_2, hash_2, _ = generate_refresh_token()

        self.assertNotEqual(raw_1, hash_1)
        self.assertNotEqual(raw_1, raw_2)
        self.assertNotEqual(hash_1, hash_2)
        self.assertEqual(hash_refresh_token(raw_1), hash_1)
        self.assertGreater(exp_1, datetime.now(timezone.utc))


if __name__ == "__main__":
    unittest.main()
