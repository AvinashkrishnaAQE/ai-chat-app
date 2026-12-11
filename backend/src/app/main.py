from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import close_db_pool, init_db_pool
from app.logger import RequestLoggingMiddleware, configure_logging, get_logger
from app.routes import api_router, health_router

configure_logging(
    log_level=settings.LOG_LEVEL,
    environment=settings.ENVIRONMENT,
    log_format=settings.LOG_FORMAT,
)
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    configure_logging(
        log_level=settings.LOG_LEVEL,
        environment=settings.ENVIRONMENT,
        log_format=settings.LOG_FORMAT,
    )
    await init_db_pool()
    logger.info("Server started", environment=settings.ENVIRONMENT)
    try:
        yield
    finally:
        await close_db_pool()
        logger.info("Server stopped")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    application = FastAPI(
        title="AI Chat App",
        description=(
            "Backend API for the AI Chat App with JWT authentication, "
            "chat management, and SSE streaming."
        ),
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.FRONTEND_ORIGIN],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.add_middleware(RequestLoggingMiddleware)

    application.include_router(health_router)
    application.include_router(api_router)
    return application


app = create_app()
