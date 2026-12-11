import unittest
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models.refresh_token import RefreshToken
from app.services import auth_service
from app.services.auth_service import AuthError
from app.utils.security import decode_access_token, hash_refresh_token
from tests.db_helpers import create_test_db


class TestAuthService(unittest.TestCase):
    def setUp(self):
        self.engine, self.SessionLocal = create_test_db()
        self.db = self.SessionLocal()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_register_and_duplicate_conflict(self):
        user = auth_service.register_user(self.db, "alice@example.com", "strongpass1", "Alice")
        self.assertEqual(user.email, "alice@example.com")
        self.assertEqual(user.full_name, "Alice")
        self.assertNotEqual(user.hashed_password, "strongpass1")

        with self.assertRaises(AuthError) as ctx:
            auth_service.register_user(self.db, "alice@example.com", "strongpass1", None)
        self.assertEqual(ctx.exception.status_code, 409)

    def test_authenticate_user_cases(self):
        user = auth_service.register_user(self.db, "bob@example.com", "strongpass1", None)

        authed = auth_service.authenticate_user(self.db, "bob@example.com", "strongpass1")
        self.assertEqual(authed.id, user.id)

        with self.assertRaises(AuthError) as wrong_pw:
            auth_service.authenticate_user(self.db, "bob@example.com", "wrongpass")
        with self.assertRaises(AuthError) as missing_user:
            auth_service.authenticate_user(self.db, "missing@example.com", "strongpass1")

        self.assertEqual(wrong_pw.exception.status_code, 401)
        self.assertEqual(missing_user.exception.status_code, 401)
        self.assertEqual(wrong_pw.exception.message, missing_user.exception.message)

        user.is_active = False
        self.db.commit()
        with self.assertRaises(AuthError) as inactive:
            auth_service.authenticate_user(self.db, "bob@example.com", "strongpass1")
        self.assertEqual(inactive.exception.status_code, 403)

    def test_issue_and_rotate_refresh_token_and_reuse_detection(self):
        user = auth_service.register_user(self.db, "carol@example.com", "strongpass1", None)
        access_1, raw_1, _ = auth_service.issue_tokens(self.db, user)

        claims = decode_access_token(access_1)
        self.assertIsNotNone(claims)
        assert claims is not None
        self.assertEqual(claims["sub"], str(user.id))

        stored_1 = self.db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_1))
        )
        self.assertIsNotNone(stored_1)
        assert stored_1 is not None
        self.assertIsNone(stored_1.revoked_at)

        rotated_user, access_2, raw_2, _ = auth_service.rotate_refresh_token(self.db, raw_1)
        self.assertEqual(rotated_user.id, user.id)
        self.assertNotEqual(raw_1, raw_2)
        self.assertIsNotNone(decode_access_token(access_2))

        self.db.refresh(stored_1)
        self.assertIsNotNone(stored_1.revoked_at)

        # Replaying old raw_1 triggers compromise detection and revokes raw_2 as well.
        with self.assertRaises(AuthError) as reuse_err:
            auth_service.rotate_refresh_token(self.db, raw_1)
        self.assertEqual(reuse_err.exception.status_code, 401)

        stored_2 = self.db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_2))
        )
        assert stored_2 is not None
        self.db.refresh(stored_2)
        self.assertIsNotNone(stored_2.revoked_at)

    def test_rotate_unknown_or_expired_token(self):
        with self.assertRaises(AuthError) as unknown_err:
            auth_service.rotate_refresh_token(self.db, "does-not-exist")
        self.assertEqual(unknown_err.exception.status_code, 401)

        user = auth_service.register_user(self.db, "dan@example.com", "strongpass1", None)
        _, raw_token, _ = auth_service.issue_tokens(self.db, user)
        record = self.db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_token))
        )
        assert record is not None
        record.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        self.db.commit()

        with self.assertRaises(AuthError) as expired_err:
            auth_service.rotate_refresh_token(self.db, raw_token)
        self.assertEqual(expired_err.exception.status_code, 401)

    def test_revoke_refresh_token(self):
        user = auth_service.register_user(self.db, "eve@example.com", "strongpass1", None)
        _, raw_token, _ = auth_service.issue_tokens(self.db, user)

        auth_service.revoke_refresh_token(self.db, raw_token)
        record = self.db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_token))
        )
        assert record is not None
        self.assertIsNotNone(record.revoked_at)

        # Revoking unknown or already-revoked tokens is a safe no-op.
        auth_service.revoke_refresh_token(self.db, raw_token)
        auth_service.revoke_refresh_token(self.db, "unknown-token")


if __name__ == "__main__":
    unittest.main()
