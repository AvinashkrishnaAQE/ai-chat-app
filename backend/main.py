from pathlib import Path
import uvicorn
from app.core.config import settings
from app.core.logging import configure_logging

BACKEND_DIR = Path(__file__).resolve().parent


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
        app_dir=str(BACKEND_DIR),
        reload_dirs=[str(BACKEND_DIR / "app")],
    )


if __name__ == "__main__":
    main()
