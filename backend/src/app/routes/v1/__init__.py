"""Version 1 API routers."""

from fastapi import APIRouter

from app.routes.v1 import auth, chats

router = APIRouter(prefix="/v1")
router.include_router(auth.router)
router.include_router(chats.router)

__all__ = ["router"]
