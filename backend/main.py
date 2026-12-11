import sys
from pathlib import Path

import uvicorn

BACKEND_DIR = Path(__file__).resolve().parent
SRC_DIR = BACKEND_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from app.config import settings  # noqa: E402
from app.logger import configure_logging  # noqa: E402


def main() -> None:
    """Start the FastAPI backend server using settings from .env.local."""
    configure_logging(
        log_level=settings.LOG_LEVEL,
        environment=settings.ENVIRONMENT,
        log_format=settings.LOG_FORMAT,
    )
    uvicorn.run(
        "app.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.ENVIRONMENT == "development",
        access_log=False,
        log_config=None,
        app_dir=str(SRC_DIR),
        reload_dirs=[str(SRC_DIR / "app")],
    )


if __name__ == "__main__":
    main()
