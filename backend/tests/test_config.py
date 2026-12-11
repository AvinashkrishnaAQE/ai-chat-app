import unittest
from pathlib import Path

from app.config import DEFAULT_SYSTEM_PROMPT, ENV_FILE, Settings


class TestConfig(unittest.TestCase):
    def test_env_file_points_to_backend_root(self):
        expected = Path(__file__).resolve().parents[1] / ".env.local"
        self.assertEqual(ENV_FILE, expected)

    def test_settings_defaults_and_overrides(self):
        cfg = Settings(
            _env_file=None,
            DATABASE_URL="postgresql://user:pass@localhost:5432/testdb",
            SECRET_KEY="super-secret",
            FRONTEND_ORIGIN="https://app.example.com",
            OPENROUTER_API_KEY="or-key",
        )
        self.assertEqual(cfg.ACCESS_TOKEN_EXPIRE_MINUTES, 15)
        self.assertEqual(cfg.REFRESH_TOKEN_EXPIRE_DAYS, 7)
        self.assertEqual(cfg.ENVIRONMENT, "development")
        self.assertEqual(cfg.LOG_LEVEL, "INFO")
        self.assertEqual(cfg.LOG_FORMAT, "auto")
        self.assertEqual(cfg.HOST, "127.0.0.1")
        self.assertEqual(cfg.PORT, 8000)
        self.assertEqual(cfg.SYSTEM_PROMPT, DEFAULT_SYSTEM_PROMPT)


if __name__ == "__main__":
    unittest.main()
