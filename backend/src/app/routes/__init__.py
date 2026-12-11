"""Top-level HTTP route registries."""

from fastapi import APIRouter

from app.routes.health import router as health_router
from app.routes.v1 import router as v1_router

api_router = APIRouter(prefix="/api")
api_router.include_router(v1_router)

__all__ = ["api_router", "health_router"]
