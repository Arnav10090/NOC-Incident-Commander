# ABOUTME: Master API router that includes all feature sub-routers.
# ABOUTME: Each developer adds their router import and include_router call here.

from fastapi import APIRouter

api_router = APIRouter()


@api_router.get("/health")
async def health_check():
    return {"status": "ok"}

from app.api.topology import router as topology_router
from app.api.alarms import router as alarms_router
from app.api.metrics import router as metrics_router
from app.api.ws import router as ws_router

api_router.include_router(topology_router, prefix="/topology", tags=["topology"])
api_router.include_router(alarms_router, prefix="/alarms", tags=["alarms"])
api_router.include_router(metrics_router, prefix="/metrics", tags=["metrics"])
api_router.include_router(ws_router, prefix="/ws", tags=["websocket"])

from app.api.incidents import router as incidents_router
api_router.include_router(incidents_router, prefix="/incidents", tags=["incidents"])

from app.api.copilot import router as copilot_router
api_router.include_router(copilot_router, prefix="/copilot", tags=["copilot"])

from app.api.scenarios import router as scenarios_router
api_router.include_router(scenarios_router, prefix="/scenarios", tags=["scenarios"])

from app.api.evaluation import router as evaluation_router
api_router.include_router(evaluation_router, prefix="/evaluation", tags=["evaluation"])

from app.api.escalation import router as escalation_router
api_router.include_router(escalation_router, prefix="/escalation", tags=["escalation"])
