from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check():
    """Return service liveness status."""
    return {"status": "ok"}
