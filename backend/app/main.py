# ABOUTME: FastAPI application entry point with CORS middleware.
# ABOUTME: Mounts the master API router under /api prefix.

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.api.router import api_router
from app.config import settings
from app.database import async_session, engine
from app.models import Base
import app.models.topology  # noqa: F401 — register models with Base
import app.models.alarm  # noqa: F401
import app.models.incident  # noqa: F401
import app.models.copilot  # noqa: F401
import app.models.scenario  # noqa: F401
import app.models.escalation  # noqa: F401

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    scheduler = None
    import sys; print(f"[ESCALATION] escalation_enabled={settings.escalation_enabled}", file=sys.stderr, flush=True)
    if settings.escalation_enabled:
        try:
            from app.models.escalation import EscalationConfigModel
            from app.services.escalation_scheduler import setup_scheduler

            async with async_session() as db:
                result = await db.execute(
                    select(EscalationConfigModel).where(EscalationConfigModel.id == "default")
                )
                config = result.scalar_one_or_none()
                if config:
                    scheduler = setup_scheduler(config)
                    scheduler.start()
                    print(f"[ESCALATION] Scheduler started — window every {config.window_interval_min}min", flush=True)
                else:
                    print("[ESCALATION] No config found — scheduler not started", flush=True)
        except Exception as e:
            print(f"[ESCALATION] Failed to start scheduler: {e}", flush=True)
            import traceback
            traceback.print_exc()

    yield

    if scheduler:
        scheduler.shutdown(wait=False)
        logger.info("Escalation scheduler stopped")


app = FastAPI(title="NOC Incident Commander", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api")
