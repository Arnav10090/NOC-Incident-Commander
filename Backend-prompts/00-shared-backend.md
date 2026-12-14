# Shared Backend Conventions

> Every developer's Claude Code MUST read this file before writing any
> backend code. It defines the TDD workflow, project setup, patterns,
> and testing conventions that keep all features consistent.

## TDD workflow (mandatory for every feature)

Every piece of functionality follows this cycle:

```
1. Write test          → test file with failing test cases
2. Run tests           → confirm they FAIL (red)
3. Implement           → write minimum code to pass
4. Run tests           → confirm they PASS (green)
5. Refactor            → clean up while tests stay green
6. Postman             → developer manually tests API endpoints
```

**Claude Code writes the test files first, runs them to confirm failure,
then implements. Never write implementation before tests.**

## Project setup (Arnav creates during Feature A)

### pyproject.toml

```toml
[project]
name = "noc-incident-commander"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115",
    "uvicorn[standard]>=0.30",
    "sqlalchemy[asyncio]>=2.0",
    "asyncpg>=0.30",
    "alembic>=1.14",
    "pydantic>=2.10",
    "pydantic-settings>=2.6",
    "networkx>=3.4",
    "websockets>=14.0",
    "httpx>=0.28",
]

[project.optional-dependencies]
dev = [
    "pytest>=8.3",
    "pytest-asyncio>=0.24",
    "pytest-cov>=6.0",
    "httpx>=0.28",
    "ruff>=0.8",
    "pyright>=1.1",
]
llm = [
    "langgraph>=0.2",
    "langchain-core>=0.3",
    "portkey-ai>=1.9",
]

[tool.pytest.ini_options]
asyncio_mode = "auto"
asyncio_default_fixture_loop_scope = "function"
testpaths = ["tests"]

[tool.ruff]
target-version = "py312"
line-length = 100
```

### Docker Compose

```yaml
services:
  db:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_DB: noc
      POSTGRES_USER: noc
      POSTGRES_PASSWORD: noc_dev
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

  api:
    build: ./backend
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
    ports:
      - "8000:8000"
    environment:
      DATABASE_URL: postgresql+asyncpg://noc:noc_dev@db:5432/noc
      PORTKEY_API_KEY: ${PORTKEY_API_KEY:-}
    volumes:
      - ./backend:/code
    depends_on:
      - db

volumes:
  pgdata:
```

### FastAPI app structure

```python
# app/main.py
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.database import engine
from app.models import Base
import app.models.topology  # noqa: F401 — register models with Base
import app.models.alarm  # noqa: F401
# Each dev adds their model import here so tables are created:
# import app.models.incident  # noqa: F401 — Sarvesh
# import app.models.copilot   # noqa: F401 — Pradyumna
# import app.models.scenario  # noqa: F401 — Aditya


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(title="NOC Incident Commander", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # Vite dev server
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api")
```

**Important:** Each dev MUST add their model import to `main.py` (the `import app.models.<feature>` lines) so SQLAlchemy registers their tables with `Base.metadata.create_all`.

```python
# app/api/router.py
from fastapi import APIRouter

api_router = APIRouter()

# Each developer adds their router here:
# from app.api.topology import router as topology_router     # Arnav
# from app.api.alarms import router as alarms_router         # Arnav
# from app.api.ws import router as ws_router                 # Arnav
# from app.api.metrics import router as metrics_router       # Arnav
# from app.api.incidents import router as incidents_router   # Sarvesh
# from app.api.copilot import router as copilot_router       # Pradyumna
# from app.api.scenarios import router as scenarios_router   # Aditya
# from app.api.evaluation import router as evaluation_router # Aditya

# api_router.include_router(topology_router, prefix="/topology", tags=["topology"])
# ... etc
```

### Database session

```python
# app/database.py
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.config import settings

engine = create_async_engine(settings.database_url)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def get_db():
    async with async_session() as session:
        yield session
```

### Config

```python
# app/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "postgresql+asyncpg://noc:noc_dev@localhost:5432/noc"
    portkey_api_key: str = ""

settings = Settings()
```

## Testing patterns

### Test fixtures (shared conftest.py)

**Important:** The test database `noc_test` must exist. Run once before tests:
```bash
docker exec docker-db-1 psql -U noc -c "CREATE DATABASE noc_test;"
```

```python
# tests/conftest.py
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.main import app
from app.database import get_db
from app.models import Base

TEST_DB_URL = "postgresql+asyncpg://noc:noc_dev@localhost:5432/noc_test"

@pytest.fixture
async def db_engine():
    engine = create_async_engine(TEST_DB_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()

@pytest.fixture
async def db_session(db_engine):
    session_maker = async_sessionmaker(db_engine, class_=AsyncSession, expire_on_commit=False)
    async with session_maker() as session:
        yield session
        await session.rollback()

@pytest.fixture
async def client(db_session):
    async def override_get_db():
        yield db_session
    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport, base_url="http://test", follow_redirects=True,
    ) as ac:
        yield ac
    app.dependency_overrides.clear()
```

Key details:
- `db_engine` creates/drops all tables per test (clean slate)
- `db_session` rolls back after each test
- `follow_redirects=True` on AsyncClient — without this, FastAPI's trailing-slash redirects cause 307 instead of the expected status code
- `asyncio_default_fixture_loop_scope = "function"` in pyproject.toml prevents scope mismatch errors with pytest-asyncio

### Test file structure

Each test file follows this pattern:

```python
# tests/test_<feature>.py
"""Tests for <feature> — written BEFORE implementation."""

import pytest
from httpx import AsyncClient

class TestServiceFunction:
    """Unit tests for the service layer."""

    async def test_happy_path(self):
        ...

    async def test_edge_case(self):
        ...

    async def test_error_case(self):
        ...

class TestAPIEndpoint:
    """Integration tests hitting the API."""

    async def test_get_returns_200(self, client: AsyncClient):
        response = await client.get("/api/...")
        assert response.status_code == 200
        data = response.json()
        # Assert response shape matches schema

    async def test_post_creates_resource(self, client: AsyncClient):
        response = await client.post("/api/...", json={...})
        assert response.status_code == 201

    async def test_not_found_returns_404(self, client: AsyncClient):
        response = await client.get("/api/.../nonexistent")
        assert response.status_code == 404
```

### Running tests

```bash
# Run all tests
pytest

# Run specific feature tests
pytest tests/test_topology.py -v

# Run with coverage
pytest --cov=app --cov-report=term-missing
```

## Error handling pattern

```python
from fastapi import HTTPException

# Standard error response — all devs use this pattern:
raise HTTPException(
    status_code=404,
    detail="Device not found"
)

# Response body will be: {"detail": "Device not found"}
```

## Postman testing workflow

After Claude Code builds and tests pass, it tells the developer:

```
All tests passing. Please verify these endpoints in Postman:

1. GET http://localhost:8000/api/endpoint
   Expected: 200, { ... shape ... }

2. POST http://localhost:8000/api/endpoint
   Body: { ... }
   Expected: 201, { ... shape ... }

3. ...
```

The developer runs these manually in Postman and confirms. Only then
is the feature marked complete.

## File comments

Every Python file starts with:

```python
# ABOUTME: One-line description of what this file does.
# ABOUTME: Second line with more context if needed.
```

## Environment variables

```
DATABASE_URL=postgresql+asyncpg://noc:noc_dev@localhost:5432/noc
PORTKEY_API_KEY=<key>           # Only needed for Feature C (Pradyumna)
ANTHROPIC_API_KEY=<key>         # Only needed for Feature C (Pradyumna)
```

Secrets go in `.env` (gitignored). Never commit secrets.

## Git rules

**Claude Code MUST NOT make git commits, pushes, or any git write operations.**
All git operations are handled by the developer manually. Claude Code writes
code and runs tests only.
