# ABOUTME: Master API router that includes all feature sub-routers.
# ABOUTME: Each developer adds their router import and include_router call here.

from fastapi import APIRouter

api_router = APIRouter()


@api_router.get("/health")
async def health_check():
    return {"status": "ok"}

# Arnav's routers — added during Feature A implementation
# from app.api.topology import router as topology_router
# from app.api.alarms import router as alarms_router
# from app.api.ws import router as ws_router
# from app.api.metrics import router as metrics_router
# api_router.include_router(topology_router, prefix="/topology", tags=["topology"])
# api_router.include_router(alarms_router, prefix="/alarms", tags=["alarms"])
# api_router.include_router(ws_router, prefix="/ws", tags=["websocket"])
# api_router.include_router(metrics_router, prefix="/metrics", tags=["metrics"])
