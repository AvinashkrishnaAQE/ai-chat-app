import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from app.db import pool as db_pool


class TestDatabasePool(unittest.IsolatedAsyncioTestCase):
    def test_normalize_postgres_dsn(self):
        self.assertEqual(
            db_pool.normalize_postgres_dsn(
                "postgresql+psycopg2://user:pass@localhost:5432/app"
            ),
            "postgresql://user:pass@localhost:5432/app",
        )
        self.assertEqual(
            db_pool.normalize_postgres_dsn("postgres://user:pass@localhost:5432/app"),
            "postgresql://user:pass@localhost:5432/app",
        )
        self.assertEqual(
            db_pool.normalize_postgres_dsn("postgresql://user:pass@localhost:5432/app"),
            "postgresql://user:pass@localhost:5432/app",
        )

    async def test_pool_lifecycle(self):
        fake_pool = MagicMock()
        fake_pool.close = AsyncMock()

        with patch.object(
            db_pool.asyncpg, "create_pool", AsyncMock(return_value=fake_pool)
        ) as mk:
            await db_pool.close_db_pool()
            with self.assertRaises(RuntimeError):
                db_pool.get_pool()

            pool = await db_pool.init_db_pool()
            self.assertIs(pool, fake_pool)
            self.assertIs(db_pool.get_pool(), fake_pool)
            mk.assert_awaited_once()

            await db_pool.close_db_pool()
            fake_pool.close.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
