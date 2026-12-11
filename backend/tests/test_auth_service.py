import unittest
from datetime import datetime, timedelta, timezone
from typing import override

from app.services import auth_service
from app.services.auth_service import AuthError
from app.utils.security import decode_access_token, hash_refresh_token
from tests.db_helpers import create_test_db


class TestAuthService(unittest.IsolatedAsyncioTestCase):
    @override
    def setUp(self):
        self.db = create_test_db()

    @override
    def tearDown(self):
        self.db.close()

    async def test_register_and_duplicate_conflict(self):
        user = await auth_service.register_user(
            self.db, "alice@example.com", "strongpass1", "Alice"
        )
        self.assertEqual(user.email, "alice@example.com")
        self.assertEqual(user.full_name, "Alice")
        self.assertNotEqual(user.hashed_password, "strongpass1")

        with self.assertRaises(AuthError) as ctx:
            await auth_service.register_user(
                self.db, "alice@example.com", "strongpass1", None
            )
        self.assertEqual(ctx.exception.status_code, 409)

    async def test_authenticate_user_cases(self):
        user = await auth_service.register_user(
            self.db, "bob@example.com", "strongpass1", None
        )

        authed = await auth_service.authenticate_user(
            self.db, "bob@example.com", "strongpass1"
        )
        self.assertEqual(authed.id, user.id)

        with self.assertRaises(AuthError) as wrong_pw:
            await auth_service.authenticate_user(
                self.db, "bob@example.com", "wrongpass"
            )
        with self.assertRaises(AuthError) as missing_user:
            await auth_service.authenticate_user(
                self.db, "missing@example.com", "strongpass1"
            )

        self.assertEqual(wrong_pw.exception.status_code, 401)
        self.assertEqual(missing_user.exception.status_code, 401)
        self.assertEqual(wrong_pw.exception.message, missing_user.exception.message)

        await self.db.execute(
            "UPDATE users SET is_active = $1 WHERE id = $2", False, user.id
        )
        with self.assertRaises(AuthError) as inactive:
            await auth_service.authenticate_user(
                self.db, "bob@example.com", "strongpass1"
            )
        self.assertEqual(inactive.exception.status_code, 403)

    async def test_issue_and_rotate_refresh_token_and_reuse_detection(self):
        user = await auth_service.register_user(
            self.db, "carol@example.com", "strongpass1", None
        )
        access_1, raw_1, _ = await auth_service.issue_tokens(self.db, user)

        claims = decode_access_token(access_1)
        self.assertIsNotNone(claims)
        assert claims is not None
        self.assertEqual(claims["sub"], str(user.id))

        stored_1 = await self.db.fetchrow(
            "SELECT * FROM refresh_tokens WHERE token_hash = $1",
            hash_refresh_token(raw_1),
        )
        self.assertIsNotNone(stored_1)
        assert stored_1 is not None
        self.assertIsNone(stored_1["revoked_at"])

        rotated_user, access_2, raw_2, _ = await auth_service.rotate_refresh_token(
            self.db, raw_1
        )
        self.assertEqual(rotated_user.id, user.id)
        self.assertNotEqual(raw_1, raw_2)
        self.assertIsNotNone(decode_access_token(access_2))

        stored_1_after = await self.db.fetchrow(
            "SELECT * FROM refresh_tokens WHERE token_hash = $1",
            hash_refresh_token(raw_1),
        )
        assert stored_1_after is not None
        self.assertIsNotNone(stored_1_after["revoked_at"])

        # Replaying old raw_1 triggers compromise detection and revokes raw_2 as well.
        with self.assertRaises(AuthError) as reuse_err:
            await auth_service.rotate_refresh_token(self.db, raw_1)
        self.assertEqual(reuse_err.exception.status_code, 401)

        stored_2 = await self.db.fetchrow(
            "SELECT * FROM refresh_tokens WHERE token_hash = $1",
            hash_refresh_token(raw_2),
        )
        assert stored_2 is not None
        self.assertIsNotNone(stored_2["revoked_at"])

    async def test_rotate_unknown_or_expired_token(self):
        with self.assertRaises(AuthError) as unknown_err:
            await auth_service.rotate_refresh_token(self.db, "does-not-exist")
        self.assertEqual(unknown_err.exception.status_code, 401)

        user = await auth_service.register_user(
            self.db, "dan@example.com", "strongpass1", None
        )
        _, raw_token, _ = await auth_service.issue_tokens(self.db, user)
        await self.db.execute(
            "UPDATE refresh_tokens SET expires_at = $1 WHERE token_hash = $2",
            datetime.now(timezone.utc) - timedelta(seconds=5),
            hash_refresh_token(raw_token),
        )

        with self.assertRaises(AuthError) as expired_err:
            await auth_service.rotate_refresh_token(self.db, raw_token)
        self.assertEqual(expired_err.exception.status_code, 401)

    async def test_revoke_refresh_token(self):
        user = await auth_service.register_user(
            self.db, "eve@example.com", "strongpass1", None
        )
        _, raw_token, _ = await auth_service.issue_tokens(self.db, user)

        await auth_service.revoke_refresh_token(self.db, raw_token)
        record = await self.db.fetchrow(
            "SELECT * FROM refresh_tokens WHERE token_hash = $1",
            hash_refresh_token(raw_token),
        )
        assert record is not None
        self.assertIsNotNone(record["revoked_at"])

        # Revoking unknown or already-revoked tokens is a safe no-op.
        await auth_service.revoke_refresh_token(self.db, raw_token)
        await auth_service.revoke_refresh_token(self.db, "unknown-token")


if __name__ == "__main__":
    unittest.main()
