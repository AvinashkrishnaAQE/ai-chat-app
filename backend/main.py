from pathlib import Path
import uvicorn
from app.core.config import settings

BACKEND_DIR = Path(__file__).resolve().parent


def main() -> None:
    """Start the FastAPI backend server using settings from .env.local."""
    uvicorn.run(
        "app.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.ENVIRONMENT == "development",
        app_dir=str(BACKEND_DIR),
        reload_dirs=[str(BACKEND_DIR / "app")],
    )


if __name__ == "__main__":
    main()
