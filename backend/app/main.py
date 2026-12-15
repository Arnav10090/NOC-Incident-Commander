# ABOUTME: FastAPI application entry point with CORS middleware.
# ABOUTME: Mounts the master API router under /api prefix.

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.database import engine
from app.models import Base
import app.models.topology  # noqa: F401 — register models with Base
import app.models.alarm  # noqa: F401
import app.models.incident  # noqa: F401
import app.models.copilot  # noqa: F401
import app.models.scenario  # noqa: F401


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(title="NOC Incident Commander", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api")
