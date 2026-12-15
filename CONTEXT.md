# NOC Incident Commander — Shared Development Context

> **For every developer's Claude Code session.** Paste or reference this
> file at the start of your session. It contains the exact contracts,
> schemas, file ownership, and integration rules that keep all 4 features
> compatible. **Do not deviate from these contracts.**

---

## Build status

> ### How this workflow works
>
> **Claude Code does the coding and testing.** The developer handles ALL
> git operations (commits, pushes, merges). Claude Code MUST NOT run
> `git commit`, `git push`, or any other git write commands.
>
> ### When you START a feature (Claude Code instructions)
>
> 1. Read this entire file for contracts and schemas
> 2. Read the Build Status section below — any feature marked COMPLETE
>    is already built. **Read its deviations and notes carefully** — they
>    override the contracts in the rest of this file wherever they conflict
> 3. Read your backend prompt from `Backend-prompts/`
> 4. Read your frontend prompt from `Frontend-prompts/`
>
> ### Build order: BACKEND FIRST, then FRONTEND
>
> All developers build their BACKEND first, following TDD:
>
> 1. **Write tests first** — test files with failing test cases
> 2. **Run tests** — confirm they FAIL (red)
> 3. **Implement** — write minimum code to make tests pass
> 4. **Run tests** — confirm they PASS (green)
> 5. **Refactor** — clean up while tests stay green
> 6. **Postman** — tell the developer which endpoints to verify manually
>
> Only after ALL backend features are built and tested do developers
> start frontend implementation.
>
> If during backend implementation you discover that frontend prompts
> need changes (new props, different data shape, extra endpoints),
> update the corresponding file in `Frontend-prompts/` immediately.
>
> ### When you FINISH a feature's BACKEND (Claude Code instructions)
>
> 1. Check the backend checkbox for your feature below (`- [ ]` → `- [x]`)
> 2. Fill in "Schema deviations" with ANY changes you made to schemas,
>    endpoints, or function signatures vs. this file —
>    even small ones (added a field, changed a type, etc.)
> 3. Fill in "Notes for next dev" with anything the next Claude Code
>    session needs (extra params, file paths that differ from plan,
>    gotchas, things that didn't work as expected)
> 4. If backend work revealed frontend changes needed, update your
>    frontend prompt file in `Frontend-prompts/`
> 5. Tell the developer to commit all code AND the updated CONTEXT.md
> 6. Tell the developer to push their branch and remind the next
>    developer to pull before starting their Claude Code session.
>
> ### When you FINISH a feature's FRONTEND (Claude Code instructions)
>
> 1. Check all remaining boxes for your feature below
> 2. Update "Schema deviations" if any new deviations arose
> 3. Tell the developer to commit all code AND the updated CONTEXT.md
> 4. Tell the developer to push and sync as above

### Feature A — Topology & Live Monitoring (Arnav)
- [x] Backend complete (topology API, alarm API, WebSocket, metrics)
- [x] Frontend complete (War Room screen)
- [x] Shared components exported (TopologyGraph with expand modal, Layout with sidebar nav)
- [x] Shared hooks exported (useAlarmWebSocket for real-time alarm/metrics streaming)
- [x] API client functions added to `api.ts` (topologyApi, alarmsApi, metricsApi, incidentsApi)
- [x] Types created in `src/types/topology.ts`, `src/types/alarm.ts`, `src/types/incident.ts`
- [x] Docker Compose working (FastAPI + PostgreSQL + Vite dev server)
- [x] Tests passing

**Backend schema deviations from CONTEXT.md:**
- Added `AlarmCreate` Pydantic schema (not in original contract) for alarm ingestion request body
- Added `POST /api/topology/generate` endpoint (in backend prompt, not in CONTEXT.md endpoints list)
- `metadata` column in DeviceModel uses Python attribute name `metadata_` to avoid SQLAlchemy reserved name conflict; JSON key is still `metadata`
- `topology_generator.py` exposes `get_current_graph()` for in-memory NetworkX graph access

**Frontend deviations from CONTEXT.md planned structure:**
- **No shadcn/ui** — using raw Tailwind CSS v4 + inline styles. Tailwind v4 uses `@tailwindcss/vite` plugin (no `tailwind.config.ts`), configured with `@import "tailwindcss"` in `index.css`.
- **Layout component** — single `components/Layout.tsx` with 64px left sidebar nav + React Router `<Outlet>`, instead of separate `AppShell.tsx`, `Sidebar.tsx`, `TopBar.tsx`.
- **War Room components** — all in `components/war-room/` directory (KpiStrip, AlarmFeed, TopologyGraph, ActiveIncidents, Timeline), not split into `components/topology/`, `components/shared/`, etc.
- **TopologyGraph** — `DeviceNode` custom React Flow node is inline in `TopologyGraph.tsx`, not a separate file. Uses hardcoded hex colors instead of CSS custom properties because React Flow's SVG canvas doesn't support CSS vars. Includes fullscreen expand modal via `createPortal`.
- **WebSocket hook** — single `hooks/useAlarmWebSocket.ts` instead of three separate hooks. Connects to both `/api/ws/alarms` and `/api/ws/metrics`, auto-reconnects every 5s.
- **API client** — uses relative `/api` prefix with Vite proxy (`vite.config.ts` proxies `/api` to backend), not `VITE_API_URL` env var.
- **No separate Badge or KpiCard components** — severity badges and KPI cards are built inline in their parent components. Other devs should build their own badge patterns matching the design system tokens in `index.css`.
- **Routing** — `App.tsx` uses `BrowserRouter` with routes: `/` (WarRoom), `/incidents` (placeholder), `/incidents/:id` (placeholder), `/scenarios` (placeholder), `/settings` (placeholder).

**Notes for Sarvesh (backend):**
- `schema_to_topology()` in `app.services.topology_generator` converts API Topology to NetworkX graph
- `alarm_processor` is a singleton at `app.services.alarm_processor.alarm_processor` — it holds WebSocket connections and dedup state
- AlarmProcessor constructor accepts configurable thresholds (`storm_alarm_threshold`, `storm_device_threshold`, etc.)
- `get_current_graph()` from `app.api.topology` returns the in-memory NetworkX graph (populated after `/api/topology/generate`)
- Test database is `noc_test` — run `docker exec docker-db-1 psql -U noc -c "CREATE DATABASE noc_test;"` before tests
- 43 tests passing across 4 test files

**Notes for all frontend developers:**
- Run `docker compose -f docker/docker-compose.yml up db api` for backend, then `cd frontend && npm run dev` locally for instant HMR
- Design system tokens are defined in `frontend/src/index.css` (CSS custom properties on `:root`) — use these in your components
- All API calls go through `frontend/src/lib/api.ts` — add your API functions there, not raw `fetch`
- All types go in `frontend/src/types/` — these match backend Pydantic schemas exactly
- Font imports: Google Fonts (Inter + JetBrains Mono) are `@import` in `index.css` before `@import "tailwindcss"`
- Add your routes in `App.tsx` and your page-specific components in `components/<your-feature>/`
- Framer Motion is available for animations — see `WarRoom.tsx` and war-room components for patterns
- TypeScript compiles with zero errors (`npx tsc --noEmit`) and Vite builds cleanly (`npx vite build`)

---

### Feature B — Root-Cause Engine & Investigation (Sarvesh)
- [x] Backend complete (scoring engine, BFS, set cover, confidence, incident API)
- [ ] Frontend complete (Incident & Approval screen)
- [x] `analyze_storm()` signature matches CONTEXT.md contract
- [ ] Copilot panel placeholder in IncidentDetail.tsx for Pradyumna
- [ ] API client functions added to `api.ts` (incidentsApi)
- [ ] Types created in `src/types/incident.ts`
- [x] Tests passing (accuracy on test scenarios)
- [x] Docker Compose working (using Arnav's setup)
- [x] Postman collection created (`postman/NOC_Incident_Commander_Feature_B.postman_collection.json`)

**Schema deviations from CONTEXT.md:**
- `candidates.id` is VARCHAR (UUID) instead of SERIAL — consistent with other tables (incidents, timeline_events) which all use UUID primary keys
- `candidates` stores signal scores in a single `signals` JSON column instead of 6 individual `signal_*` FLOAT columns — the JSON keys match `SignalScores` schema exactly (`coverage`, `precision`, `time_first`, `silence`, `direct_evidence`, `change_correlation`). This is more extensible and avoids wide table rows.
- `analyze_storm()` uses `None` defaults instead of mutable `[]` defaults: `maintenance_devices: list[str] | None = None` and `recent_changes: list[dict] | None = None`. This is a Python best practice fix (mutable default arguments are a known bug pattern). Internally defaults to `[]`, so callers can pass `[]` or omit the argument — behavior is identical.
- `change_correlation` signal function takes an additional `storm_time: datetime` parameter to enforce the 60-minute upper bound correctly (changes after the storm time are excluded)
- `blast_radius()` in `rca_signals.py` is a public function (not prefixed with `_`) because it is imported by `rca_engine.py` and `set_cover.py`

**Notes for Pradyumna:**
- Incident API endpoints: `POST /api/incidents`, `GET /api/incidents/{id}`, `POST /{id}/approve`, `POST /{id}/reject`, `POST /{id}/escalate`, `GET /{id}/timeline`
- `Incident` schema includes `top_candidate: Candidate | None` — the top-ranked candidate, for quick access
- Confidence threshold is 0.70 — incidents with top candidate confidence below this are auto-escalated (`status = "escalated"`)
- Timeline events track: `storm_detected`, `analysis_started`, `analysis_complete`, `escalated` (auto), `approved`, `rejected`, `escalated` (manual)
- CandidateModel stores signals as JSON — parse with `SignalScores(**candidate.signals)` if needed

**Notes for Aditya:**
- `analyze_storm()` is in `app.services.rca_engine` — import directly: `from app.services.rca_engine import analyze_storm`
- Signature: `analyze_storm(topology: nx.Graph, alarms: list[Alarm], maintenance_devices: list[str] | None = None, recent_changes: list[dict] | None = None) -> list[Candidate]`
- Pass `maintenance_devices=["DEV-01"]` to test maintenance decoy filtering, `recent_changes=[{"device_id": "...", "change_type": "config", "timestamp": datetime}]` for change correlation
- Each `Candidate` returned has `.signals` as a `SignalScores` Pydantic model (not a dict) — call `.model_dump()` to get the dict
- Signal weights: coverage=0.30, precision=0.15, time_first=0.15, silence=0.10, direct_evidence=0.20, change_correlation=0.10
- 88 unit tests cover all edge cases across rca_signals, confidence, set_cover, rca_engine, and api_incidents
- Greedy set cover (`app.services.set_cover.greedy_set_cover`) is exposed separately if you need it for multi-fault scenario evaluation

---

### Feature C — AI Copilot & Automation (Pradyumna)
- [x] Backend complete (LangGraph workflow, explanation, severity, ticket, runbooks, validators)
- [ ] Frontend complete (CopilotPanel integrated into IncidentDetail)
- [ ] Shared AI components exported (AiBadge, AiBorder, ConfidenceBar)
- [ ] API client functions added to `api.ts` (copilotApi)
- [ ] Types created in `src/types/copilot.ts`
- [x] Tests passing

**Schema deviations from CONTEXT.md:**
- Runbook retrieval uses in-memory keyword similarity search instead of pgvector embeddings. The `runbooks/` directory contains 5 markdown files loaded at startup. pgvector can be added as an enhancement when embedding API is configured.
- `ExplanationModel.id` and `TicketDraftModel.id` use auto-increment INTEGER primary keys (not UUID strings like incidents/candidates). This matches the original CONTEXT.md DDL.
- Added `explanation_model`, `explanation_latency_ms`, `ticket_model` fields to the internal workflow state (not exposed in API response schemas — those match the contract exactly).
- When `PORTKEY_API_KEY` is empty (default), all LLM endpoints return deterministic mock responses with `model: "mock"`. This allows testing without API keys.
- Chat endpoint validates non-empty message via Pydantic field_validator (returns 422 for empty string).

**Notes for Aditya:**
- Copilot endpoints: `POST /api/copilot/explain/{id}`, `POST /api/copilot/severity/{id}`, `POST /api/copilot/ticket/{id}`, `GET /api/copilot/runbooks?device_type=...&fault_type=...`, `POST /api/copilot/chat/{id}`
- All endpoints require a valid incident_id (from Feature B's incidents table) except `/runbooks`
- `RunbookRetriever` is a singleton loaded at module import — call `.search(device_type, fault_type)` for runbook matches
- Validators in `app.services.llm_validators` are standalone pure functions — can be used independently for validation in other features
- 61 tests across 4 test files: `test_llm_validators.py` (24), `test_runbook_retriever.py` (13), `test_llm_workflow.py` (12), `test_api_copilot.py` (12)

---

### Feature D — Scenario Lab & Evaluation (Aditya)
- [x] Backend complete (scenarios, fault injector, runner, evaluation, AI controls)
- [ ] Frontend complete (Scenario Lab + Evaluation & AI Controls screens)
- [x] All 30 scenario YAML files in `scenarios/`
- [ ] API client functions added to `api.ts` (scenariosApi, evaluationApi)
- [ ] Types created in `src/types/scenario.ts`
- [x] Tests passing

**Schema deviations from CONTEXT.md:**

- `EvalSummary` has two additional fields: `baselines: dict[str, dict]` (keys: `random_guess`, `most_connected`; values have `top1_accuracy`, `top3_accuracy`, `mean_mrr`) and `calibration_buckets: list[CalibrationBucket]` (each bucket: `predicted`, `actual`, `count`). Both default to empty so the response shape is backward-compatible.
- Added `CalibrationBucket` Pydantic model in `schemas/scenario.py` for calibration curve data.

**Notes:**

- **Fault injector** adds 0–5 s random jitter to alarm timestamps for realism. This means top-1 accuracy for some scenarios depends on timing; SF-01 (core router failure) reliably lands in top-3 but not always top-1 because AGG switches have larger blast radii than core routers in the redundant dual-uplink topology.
- **Scenario API endpoints are stateless** — they call `generate_topology()` and run the RCA engine on each request. Results are not persisted to the database.
- **AI controls endpoint** returns 7 static control definitions with the current UTC timestamp as `last_verified`.
- **`compute_baselines()`** is available in `evaluation.py` for random-guess and most-connected baselines but is not exposed as a separate API endpoint (no endpoint in the contract). It is called internally by `compute_summary()` if needed.
- **Maintenance-decoy scenarios** extract non-ground-truth faulted devices as the `maintenance_devices` parameter to `analyze_storm()`.
- **39 total backend tests**: 9 fault-injector, 11 scenario-runner, 10 evaluation, 6 API-scenarios, 3 API-evaluation.

---

## Project summary

AI-assisted root-cause analysis for telecom alarm storms. A graph-based
deterministic engine scores candidate root causes using 6 weighted signals
over the network topology. The LLM layer handles explanation and drafting
only — never root-cause decisions. Every action requires human approval.

**Tech stack:**
- Backend: Python 3.12, FastAPI, NetworkX, PostgreSQL 16 + pgvector, LangGraph, Portkey
- Frontend: React 18 + TypeScript + Vite, Tailwind CSS v4, React Flow (@xyflow/react), Apache ECharts, Framer Motion, Lucide React
- Infrastructure: Docker Compose

---

## Build order

**BACKEND FIRST** — all backend is built and tested before any frontend.

| Phase | Who              | What                                  | Depends on |
|-------|------------------|---------------------------------------|------------|
| 1     | Arnav            | A Backend — Topology & Alarm APIs     | Nothing    |
| 2     | Sarvesh          | B Backend — RCA Engine & Incident API | A backend  |
| 3     | Pradyumna + Aditya | C Backend (Pradyumna) + D Backend (Aditya) in parallel | A + B backend |
| 4     | All              | Frontend for all features             | All backend complete |

Pradyumna and Aditya work **in parallel** in Phase 3 — their features do not
touch each other's files or endpoints.

Frontend (Phase 4) starts only after all backend features pass tests and
Postman verification.

---

## Repository structure

```
NOC_Incident_Commander/
│
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                  ← FastAPI app entry [Arnav creates, others DO NOT modify]
│   │   ├── config.py                ← Settings / env vars [Arnav]
│   │   ├── database.py              ← DB connection + session [Arnav]
│   │   │
│   │   ├── models/                  ← SQLAlchemy ORM models
│   │   │   ├── __init__.py
│   │   │   ├── topology.py          ← [Arnav] devices, links tables
│   │   │   ├── alarm.py             ← [Arnav] alarms, alarm_storms tables
│   │   │   ├── incident.py          ← [Sarvesh] incidents, candidates tables
│   │   │   ├── copilot.py           ← [Pradyumna] explanations, ticket_drafts tables
│   │   │   └── scenario.py          ← [Aditya] scenarios, scenario_results tables
│   │   │
│   │   ├── schemas/                 ← Pydantic request/response schemas
│   │   │   ├── __init__.py
│   │   │   ├── topology.py          ← [Arnav]
│   │   │   ├── alarm.py             ← [Arnav]
│   │   │   ├── incident.py          ← [Sarvesh]
│   │   │   ├── copilot.py           ← [Pradyumna]
│   │   │   └── scenario.py          ← [Aditya]
│   │   │
│   │   ├── api/                     ← Route handlers
│   │   │   ├── __init__.py
│   │   │   ├── router.py            ← [Arnav creates] master router, includes all sub-routers
│   │   │   ├── topology.py          ← [Arnav]
│   │   │   ├── alarms.py            ← [Arnav]
│   │   │   ├── ws.py                ← [Arnav] WebSocket endpoints
│   │   │   ├── metrics.py           ← [Arnav]
│   │   │   ├── incidents.py         ← [Sarvesh]
│   │   │   ├── copilot.py           ← [Pradyumna]
│   │   │   ├── scenarios.py         ← [Aditya]
│   │   │   └── evaluation.py        ← [Aditya]
│   │   │
│   │   └── services/                ← Business logic
│   │       ├── __init__.py
│   │       ├── topology_generator.py ← [Arnav]
│   │       ├── alarm_processor.py    ← [Arnav]
│   │       ├── rca_engine.py         ← [Sarvesh] the 6-signal scoring engine
│   │       ├── rca_signals.py        ← [Sarvesh] individual signal computations
│   │       ├── set_cover.py          ← [Sarvesh] greedy set cover for multi-fault
│   │       ├── confidence.py         ← [Sarvesh] calibration
│   │       ├── llm_workflow.py       ← [Pradyumna] LangGraph workflow
│   │       ├── llm_validators.py     ← [Pradyumna] hallucination guard, format check
│   │       ├── runbook_retriever.py  ← [Pradyumna] pgvector similarity search
│   │       ├── scenario_runner.py    ← [Aditya]
│   │       ├── fault_injector.py     ← [Aditya]
│   │       └── evaluation.py         ← [Aditya] metrics computation
│   │
│   ├── migrations/                  ← Alembic
│   │   └── versions/               ← Each dev creates their own migration files
│   ├── tests/
│   │   ├── test_topology.py         ← [Arnav]
│   │   ├── test_alarms.py           ← [Arnav]
│   │   ├── test_rca_engine.py       ← [Sarvesh]
│   │   ├── test_signals.py          ← [Sarvesh]
│   │   ├── test_copilot.py          ← [Pradyumna]
│   │   ├── test_validators.py       ← [Pradyumna]
│   │   ├── test_scenarios.py        ← [Aditya]
│   │   └── test_evaluation.py       ← [Aditya]
│   ├── pyproject.toml
│   ├── Dockerfile
│   └── alembic.ini
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx                  ← [Arnav] routing + BrowserRouter setup
│   │   ├── App.css                  ← (empty, cleared of Vite boilerplate)
│   │   ├── main.tsx                 ← [Arnav] entry point
│   │   ├── index.css                ← [Arnav] design system tokens, fonts, animations
│   │   │
│   │   ├── types/                   ← Shared TypeScript types (match backend schemas EXACTLY)
│   │   │   ├── topology.ts          ← [Arnav] Device, Link, Topology
│   │   │   ├── alarm.ts             ← [Arnav] Alarm, AlarmStorm, DashboardMetrics, WsMessage types
│   │   │   ├── incident.ts          ← [Arnav] Incident, Candidate, SignalScores, TimelineEvent
│   │   │   ├── copilot.ts           ← [Pradyumna creates]
│   │   │   └── scenario.ts          ← [Aditya creates]
│   │   │
│   │   ├── lib/
│   │   │   ├── api.ts               ← [Arnav] shared API client (topologyApi, alarmsApi, metricsApi, incidentsApi)
│   │   │   └── utils.ts             ← [Arnav] formatDuration, relativeTime, severityColor helpers
│   │   │
│   │   ├── components/
│   │   │   ├── Layout.tsx           ← [Arnav] 64px sidebar nav + Outlet (replaces planned AppShell/Sidebar/TopBar)
│   │   │   ├── war-room/            ← [Arnav] War Room components
│   │   │   │   ├── KpiStrip.tsx     ← 5 KPI cards with trend arrows, sparklines, storm flash
│   │   │   │   ├── AlarmFeed.tsx    ← scrolling alarm list with severity badges, click-to-select
│   │   │   │   ├── TopologyGraph.tsx← React Flow graph + DeviceNode + fullscreen expand modal
│   │   │   │   ├── ActiveIncidents.tsx ← incident cards with severity/status badges
│   │   │   │   └── Timeline.tsx     ← ECharts area chart with spike threshold coloring
│   │   │   ├── incident/            ← [Sarvesh creates] Incident-specific components
│   │   │   ├── copilot/             ← [Pradyumna creates] Copilot panel components
│   │   │   │   ├── AiBadge.tsx      ← [Pradyumna] AI content marker
│   │   │   │   ├── AiBorder.tsx     ← [Pradyumna] AI content border wrapper
│   │   │   │   ├── ConfidenceBar.tsx← [Pradyumna] confidence indicator
│   │   │   │   └── CopilotPanel.tsx ← [Pradyumna] slide-out panel
│   │   │   ├── scenario-lab/        ← [Aditya creates] Scenario Lab components
│   │   │   └── evaluation/          ← [Aditya creates] Evaluation components
│   │   │
│   │   ├── pages/
│   │   │   ├── WarRoom.tsx          ← [Arnav] main dashboard page, composes all war-room components
│   │   │   ├── IncidentDetail.tsx   ← [Sarvesh creates]
│   │   │   ├── ScenarioLab.tsx      ← [Aditya creates]
│   │   │   └── Evaluation.tsx       ← [Aditya creates]
│   │   │
│   │   └── hooks/
│   │       ├── useAlarmWebSocket.ts ← [Arnav] real-time alarm + metrics WebSocket (auto-reconnect)
│   │       └── useIncident.ts       ← [Sarvesh creates]
│   │
│   ├── package.json
│   ├── vite.config.ts               ← Tailwind v4 plugin + /api proxy to backend
│   ├── tsconfig.json
│   ├── tsconfig.app.json
│   └── Dockerfile                   ← Node 20 Alpine, runs vite dev --host 0.0.0.0
│
├── scenarios/                       ← [Aditya] YAML scenario definitions
│   ├── single-fault/
│   ├── multi-fault/
│   ├── silent-failure/
│   ├── maintenance-decoy/
│   ├── backup-path/
│   ├── shared-risk/
│   ├── cascading/
│   └── ambiguous/
│
├── docker/
│   └── docker-compose.yml           ← [Arnav creates]
│
├── CONTEXT.md                       ← THIS FILE
├── PLAN.md
├── Backend-prompts/                 ← Backend implementation prompts per developer
├── Frontend-prompts/                ← Frontend design prompts per developer
└── docs/
```

### File ownership rules

1. **Only modify files you own** (marked with your dev number above).
2. **Never modify another dev's files** unless coordinating in person.
3. **Shared files** (`App.tsx`, `api.ts`, `router.py`) are created by Arnav.
   Later devs: **add your routes/endpoints at the end** — do not reorganize.
4. When adding to `router.py`, each dev adds one line:
   ```python
   # In router.py — Arnav creates this pattern:
   from app.api import topology, alarms, ws, metrics    # Arnav
   from app.api import incidents                         # Sarvesh adds
   from app.api import copilot                           # Pradyumna adds
   from app.api import scenarios, evaluation             # Aditya adds
   ```
5. When adding to `App.tsx` routes, each dev adds their route block at the end.

---

## Exact data schemas

These are the **binding contracts**. Backend Pydantic models and frontend
TypeScript types MUST match these exactly. Field names are `snake_case`
everywhere (Python and JSON responses). The frontend types mirror them.

### Enums (shared across features)

```python
# Used by everyone — define once in schemas/__init__.py

class DeviceType(str, Enum):
    ROUTER = "router"
    SWITCH = "switch"
    OLT = "olt"
    SERVER = "server"
    POWER_FEED = "power_feed"
    DUCT = "duct"

class DeviceStatus(str, Enum):
    HEALTHY = "healthy"
    ALARMING = "alarming"
    SILENT = "silent"
    MAINTENANCE = "maintenance"

class LinkType(str, Enum):
    PHYSICAL = "physical"
    LOGICAL = "logical"
    POWER = "power"
    SHARED_RISK = "shared_risk"

class AlarmSeverity(str, Enum):
    CRITICAL = "critical"
    MAJOR = "major"
    MINOR = "minor"
    WARNING = "warning"

class IncidentStatus(str, Enum):
    INVESTIGATING = "investigating"
    AWAITING_APPROVAL = "awaiting_approval"
    APPROVED = "approved"
    REJECTED = "rejected"
    ESCALATED = "escalated"
```

### Feature A schemas (Arnav creates)

```python
# schemas/topology.py

class Device(BaseModel):
    id: str
    name: str
    type: DeviceType
    status: DeviceStatus = DeviceStatus.HEALTHY
    x: float | None = None
    y: float | None = None
    metadata: dict = {}

class Link(BaseModel):
    id: str
    source_id: str
    target_id: str
    type: LinkType
    status: str = "up"

class Topology(BaseModel):
    devices: list[Device]
    links: list[Link]
```

```python
# schemas/alarm.py

class Alarm(BaseModel):
    id: str
    device_id: str
    alarm_type: str
    severity: AlarmSeverity
    timestamp: datetime
    cleared: bool = False
    description: str = ""

class AlarmStorm(BaseModel):
    id: str
    alarm_ids: list[str]
    device_ids: list[str]
    start_time: datetime
    end_time: datetime | None = None

class DashboardMetrics(BaseModel):
    active_storms: int
    total_alarms: int
    affected_devices: int
    alarm_rate: float                        # alarms/min, last 5 min
    alarm_rate_history: list[dict]           # [{timestamp: str, rate: float}] last 60 min
    mean_duration_seconds: int
```

### Feature B schemas (Sarvesh creates)

```python
# schemas/incident.py

class SignalScores(BaseModel):
    coverage: float        # 0-1
    precision: float       # 0-1
    time_first: float      # 0-1
    silence: float         # 0-1
    direct_evidence: float # 0-1
    change_correlation: float  # 0-1

class Candidate(BaseModel):
    device_id: str
    device_name: str
    device_type: DeviceType
    rank: int
    score: float           # weighted composite, 0-1
    confidence: float      # calibrated, 0-1
    signals: SignalScores

class Incident(BaseModel):
    id: str
    storm_id: str
    status: IncidentStatus
    candidates: list[Candidate]
    top_candidate: Candidate | None = None
    alarm_count: int
    affected_device_count: int
    created_at: datetime
    resolved_at: datetime | None = None

class TimelineEvent(BaseModel):
    id: str
    incident_id: str
    event_type: str    # "alarm" | "storm_detected" | "analysis_started"
                       # | "analysis_complete" | "approved" | "rejected" | "escalated"
    timestamp: datetime
    description: str
    metadata: dict = {}

class IncidentCreate(BaseModel):
    storm_id: str
```

### Feature C schemas (Pradyumna creates)

```python
# schemas/copilot.py

class Explanation(BaseModel):
    incident_id: str
    text: str                      # markdown
    sources: list[str]
    model: str
    latency_ms: int

class SeverityAssessment(BaseModel):
    incident_id: str
    severity: str                  # "P1" | "P2" | "P3" | "P4"
    reasoning: str
    model: str

class TicketDraft(BaseModel):
    title: str
    description: str
    impact: str                    # "1-High" | "2-Medium" | "3-Low"
    urgency: str                   # "1-High" | "2-Medium" | "3-Low"
    affected_cis: list[str]        # device names
    recommended_actions: list[str]

class RunbookMatch(BaseModel):
    title: str
    excerpt: str
    relevance_score: float         # 0-1
    source: str

class ChatMessage(BaseModel):
    message: str

class ChatResponse(BaseModel):
    incident_id: str
    message: str                   # markdown
    model: str
    latency_ms: int
```

### Feature D schemas (Aditya creates)

```python
# schemas/scenario.py

class FaultSpec(BaseModel):
    device_id: str
    fault_type: str                # "down" | "degraded" | "silent"
    alarms: list[dict]             # [{"alarm_type": str, "severity": AlarmSeverity}]

class Scenario(BaseModel):
    id: str
    name: str
    category: str                  # "single_fault" | "multi_fault" | "silent_failure"
                                   # | "maintenance_decoy" | "backup_path"
                                   # | "shared_risk" | "cascading" | "ambiguous"
    description: str
    difficulty: str                # "easy" | "medium" | "hard"
    topology_override: Topology | None = None
    faults: list[FaultSpec]
    ground_truth: list[str]        # device IDs of actual root causes

class ScenarioResult(BaseModel):
    scenario_id: str
    top1_match: bool
    top3_match: bool
    mrr: float
    confidence: float
    time_ms: int
    candidates: list[Candidate]

class CalibrationBucket(BaseModel):
    predicted: float
    actual: float
    count: int

class EvalSummary(BaseModel):
    top1_accuracy: float
    top3_accuracy: float
    mean_mrr: float
    mean_mttr_ms: int
    calibration_error: float
    by_category: dict[str, dict]   # {category: {top1: float, top3: float, mrr: float}}
    baselines: dict[str, dict] = {}              # {random_guess: {...}, most_connected: {...}}
    calibration_buckets: list[CalibrationBucket] = []

class AIControl(BaseModel):
    id: str
    name: str
    description: str
    status: str                    # "pass" | "fail" | "warn"
    evidence: str
    last_verified: datetime
```

### Shared error format (all devs use this)

```python
# Every API error returns this shape:
class ErrorResponse(BaseModel):
    error: str           # short code, e.g. "not_found", "validation_error"
    detail: str          # human-readable message
    status_code: int
```

---

## API endpoints

Every endpoint is prefixed with `/api`. All request/response bodies are JSON.
Timestamps are ISO 8601 strings.

### Feature A endpoints (Arnav)

```
GET    /api/topology                         → Topology
GET    /api/topology/devices/{device_id}     → Device
GET    /api/topology/subgraph?center={device_id}&hops=2  → Topology

POST   /api/alarms                           → Alarm (201)
       Body: {device_id, alarm_type, severity, description?}
       Returns 200 with existing alarm if deduplicated (same device+type within 60s)
       Returns 409 if alarm suppressed by flapping detection (>3 clear/raise cycles in 5 min)
GET    /api/alarms?severity=critical&cleared=false  → list[Alarm]
POST   /api/alarms/{alarm_id}/clear          → Alarm

GET    /api/alarms/storms                    → list[AlarmStorm]
GET    /api/alarms/storms/{storm_id}         → AlarmStorm

GET    /api/metrics/dashboard                → DashboardMetrics

GET    /api/health                           → {"status": "ok"}
```

### Feature A WebSocket (Arnav)

```
WS /api/ws/alarms
   Server sends JSON messages:
   {"type": "new_alarm",      "data": <Alarm>}
   {"type": "alarm_cleared",  "data": {"alarm_id": "..."}}
   {"type": "storm_detected", "data": <AlarmStorm>}

WS /api/ws/metrics
   Server sends JSON messages:
   {"type": "metrics_update",  "data": <DashboardMetrics>}
   Sent every 5 seconds.
```

### Feature B endpoints (Sarvesh)

```
POST   /api/incidents                        → Incident
       Body: IncidentCreate {storm_id}
GET    /api/incidents?status=investigating   → list[Incident]
GET    /api/incidents/{incident_id}          → Incident
POST   /api/incidents/{incident_id}/approve  → Incident
POST   /api/incidents/{incident_id}/reject   → Incident
POST   /api/incidents/{incident_id}/escalate → Incident
GET    /api/incidents/{incident_id}/timeline → list[TimelineEvent]
```

### Feature C endpoints (Pradyumna)

```
POST   /api/copilot/explain/{incident_id}    → Explanation
POST   /api/copilot/severity/{incident_id}   → SeverityAssessment
POST   /api/copilot/ticket/{incident_id}     → TicketDraft
GET    /api/copilot/runbooks?device_type=router&fault_type=down  → list[RunbookMatch]
POST   /api/copilot/chat/{incident_id}       → ChatResponse
       Body: ChatMessage {message}
```

### Feature D endpoints (Aditya)

```
GET    /api/scenarios                        → list[Scenario]
GET    /api/scenarios/{scenario_id}          → Scenario
POST   /api/scenarios/{scenario_id}/run      → ScenarioResult
POST   /api/scenarios/run-all                → list[ScenarioResult]
GET    /api/evaluation/summary               → EvalSummary
GET    /api/evaluation/controls              → list[AIControl]
```

---

## Frontend routing

```typescript
// App.tsx — ACTUAL route configuration (Arnav created, others add their routes)
// Uses BrowserRouter + Layout wrapper with 64px sidebar nav

<BrowserRouter>
  <Routes>
    <Route element={<Layout />}>
      <Route path="/" element={<WarRoom />} />                  {/* Arnav — done */}
      <Route path="/incidents" element={<Placeholder />} />      {/* Sarvesh replaces */}
      <Route path="/incidents/:id" element={<Placeholder />} />  {/* Sarvesh replaces */}
      <Route path="/scenarios" element={<Placeholder />} />      {/* Aditya replaces */}
      <Route path="/settings" element={<Placeholder />} />
    </Route>
  </Routes>
</BrowserRouter>
```

**When adding your page:** Import your page component and replace the `<Placeholder />`
element for your route. The Layout wraps all routes with the sidebar nav automatically.

The AI Copilot (Pradyumna) is **not a route**. It is a slide-out panel rendered
inside `IncidentDetail.tsx`. Sarvesh adds a toggle button; Pradyumna provides the
`<CopilotPanel incidentId={id} />` component that Sarvesh renders when toggled.

### Sidebar navigation items (actual)

```typescript
// In Layout.tsx — 4 nav links using Lucide React icons:
// /           → Activity icon    → "War Room"
// /incidents  → Shield icon      → "Incidents"
// /scenarios  → FlaskConical icon → "Scenarios"
// /settings   → Settings icon    → "Settings"
// Active state: left 2px blue accent bar, icon highlighted
```

---

## Frontend shared API client

Arnav created `src/lib/api.ts`. All devs use it for HTTP calls.
The API client uses a relative `/api` prefix — Vite proxies this to the backend
(`vite.config.ts` has `server.proxy['/api'] → API_URL env var or localhost:8000`).

```typescript
// src/lib/api.ts — ACTUAL implementation

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

// Arnav adds:
export const topologyApi = {
  getTopology: () => request<Topology>("/topology"),
  getDevice: (id: string) => request<Device>(`/topology/devices/${id}`),
  getSubgraph: (center: string, hops = 2) =>
    request<Topology>(`/topology/subgraph?center=${center}&hops=${hops}`),
};

export const alarmsApi = {
  getAlarms: (params?: Record<string, string>) =>
    request<Alarm[]>(`/alarms?${new URLSearchParams(params)}`),
  getStorms: () => request<AlarmStorm[]>("/alarms/storms"),
  getStorm: (id: string) => request<AlarmStorm>(`/alarms/storms/${id}`),
};

export const metricsApi = {
  getDashboard: () => request<DashboardMetrics>("/metrics/dashboard"),
};

// Sarvesh adds:
export const incidentsApi = {
  create: (stormId: string) =>
    request<Incident>("/incidents", { method: "POST", body: JSON.stringify({ storm_id: stormId }) }),
  list: (status?: string) =>
    request<Incident[]>(`/incidents${status ? `?status=${status}` : ""}`),
  get: (id: string) => request<Incident>(`/incidents/${id}`),
  approve: (id: string) =>
    request<Incident>(`/incidents/${id}/approve`, { method: "POST" }),
  reject: (id: string) =>
    request<Incident>(`/incidents/${id}/reject`, { method: "POST" }),
  escalate: (id: string) =>
    request<Incident>(`/incidents/${id}/escalate`, { method: "POST" }),
  getTimeline: (id: string) =>
    request<TimelineEvent[]>(`/incidents/${id}/timeline`),
};

// Pradyumna adds:
export const copilotApi = {
  explain: (incidentId: string) =>
    request<Explanation>(`/copilot/explain/${incidentId}`, { method: "POST" }),
  severity: (incidentId: string) =>
    request<SeverityAssessment>(`/copilot/severity/${incidentId}`, { method: "POST" }),
  ticket: (incidentId: string) =>
    request<TicketDraft>(`/copilot/ticket/${incidentId}`, { method: "POST" }),
  runbooks: (deviceType: string, faultType: string) =>
    request<RunbookMatch[]>(`/copilot/runbooks?device_type=${deviceType}&fault_type=${faultType}`),
  chat: (incidentId: string, message: string) =>
    request<ChatResponse>(`/copilot/chat/${incidentId}`, {
      method: "POST", body: JSON.stringify({ message }),
    }),
};

// Aditya adds:
export const scenariosApi = {
  list: () => request<Scenario[]>("/scenarios"),
  get: (id: string) => request<Scenario>(`/scenarios/${id}`),
  run: (id: string) => request<ScenarioResult>(`/scenarios/${id}/run`, { method: "POST" }),
  runAll: () => request<ScenarioResult[]>("/scenarios/run-all", { method: "POST" }),
};

export const evaluationApi = {
  summary: () => request<EvalSummary>("/evaluation/summary"),
  controls: () => request<AIControl[]>("/evaluation/controls"),
};
```

---

## Frontend TypeScript types

Each dev creates their type file in `src/types/`. These MUST match the
backend Pydantic schemas field-for-field. All use `snake_case` keys
(matching JSON from FastAPI).

```typescript
// src/types/topology.ts — Arnav
export type DeviceType = "router" | "switch" | "olt" | "server" | "power_feed" | "duct";
export type DeviceStatus = "healthy" | "alarming" | "silent" | "maintenance";
export type LinkType = "physical" | "logical" | "power" | "shared_risk";

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  status: DeviceStatus;
  x?: number;
  y?: number;
  metadata?: Record<string, unknown>;
}

export interface Link {
  id: string;
  source_id: string;
  target_id: string;
  type: LinkType;
  status: string;
}

export interface Topology {
  devices: Device[];
  links: Link[];
}
```

```typescript
// src/types/alarm.ts — Arnav
export type AlarmSeverity = "critical" | "major" | "minor" | "warning";

export interface Alarm {
  id: string;
  device_id: string;
  alarm_type: string;
  severity: AlarmSeverity;
  timestamp: string;   // ISO 8601
  cleared: boolean;
  description: string;
}

export interface AlarmStorm {
  id: string;
  alarm_ids: string[];
  device_ids: string[];
  start_time: string;
  end_time?: string;
}

export interface DashboardMetrics {
  active_storms: number;
  total_alarms: number;
  affected_devices: number;
  alarm_rate: number;
  alarm_rate_history: Array<{ timestamp: string; rate: number }>;
  mean_duration_seconds: number;
}

// WebSocket message types
export type WsAlarmMessage =
  | { type: "new_alarm"; data: Alarm }
  | { type: "alarm_cleared"; data: { alarm_id: string } }
  | { type: "storm_detected"; data: AlarmStorm };

export type WsMetricsMessage =
  | { type: "metrics_update"; data: DashboardMetrics };
```

```typescript
// src/types/incident.ts — Sarvesh
export type IncidentStatus =
  "investigating" | "awaiting_approval" | "approved" | "rejected" | "escalated";

export interface SignalScores {
  coverage: number;
  precision: number;
  time_first: number;
  silence: number;
  direct_evidence: number;
  change_correlation: number;
}

export interface Candidate {
  device_id: string;
  device_name: string;
  device_type: DeviceType;    // import from topology.ts
  rank: number;
  score: number;
  confidence: number;
  signals: SignalScores;
}

export interface Incident {
  id: string;
  storm_id: string;
  status: IncidentStatus;
  candidates: Candidate[];
  top_candidate?: Candidate;
  alarm_count: number;
  affected_device_count: number;
  created_at: string;
  resolved_at?: string;
}

export interface TimelineEvent {
  id: string;
  incident_id: string;
  event_type: string;
  timestamp: string;
  description: string;
  metadata?: Record<string, unknown>;
}
```

```typescript
// src/types/copilot.ts — Pradyumna
export interface Explanation {
  incident_id: string;
  text: string;
  sources: string[];
  model: string;
  latency_ms: number;
}

export interface SeverityAssessment {
  incident_id: string;
  severity: string;
  reasoning: string;
  model: string;
}

export interface TicketDraft {
  title: string;
  description: string;
  impact: string;
  urgency: string;
  affected_cis: string[];
  recommended_actions: string[];
}

export interface RunbookMatch {
  title: string;
  excerpt: string;
  relevance_score: number;
  source: string;
}

export interface ChatResponse {
  incident_id: string;
  message: string;
  model: string;
  latency_ms: number;
}
```

```typescript
// src/types/scenario.ts — Aditya
export interface FaultSpec {
  device_id: string;
  fault_type: string;
  alarms: Array<{ alarm_type: string; severity: AlarmSeverity }>;
}

export interface Scenario {
  id: string;
  name: string;
  category: string;
  description: string;
  difficulty: string;
  topology_override?: Topology;    // import from topology.ts
  faults: FaultSpec[];
  ground_truth: string[];
}

export interface ScenarioResult {
  scenario_id: string;
  top1_match: boolean;
  top3_match: boolean;
  mrr: number;
  confidence: number;
  time_ms: number;
  candidates: Candidate[];        // import from incident.ts
}

export interface CalibrationBucket {
  predicted: number;
  actual: number;
  count: number;
}

export interface EvalSummary {
  top1_accuracy: number;
  top3_accuracy: number;
  mean_mrr: number;
  mean_mttr_ms: number;
  calibration_error: number;
  by_category: Record<string, Record<string, number>>;
  baselines: Record<string, Record<string, number>>;
  calibration_buckets: CalibrationBucket[];
}

export interface AIControl {
  id: string;
  name: string;
  description: string;
  status: string;
  evidence: string;
  last_verified: string;
}
```

---

## Database tables

Each dev owns their tables. No two devs write to the same table.

### Arnav tables

```sql
CREATE TABLE devices (
    id VARCHAR PRIMARY KEY,
    name VARCHAR NOT NULL,
    type VARCHAR NOT NULL,         -- DeviceType enum values
    status VARCHAR NOT NULL DEFAULT 'healthy',
    x FLOAT,
    y FLOAT,
    metadata JSONB DEFAULT '{}'
);

CREATE TABLE links (
    id VARCHAR PRIMARY KEY,
    source_id VARCHAR NOT NULL REFERENCES devices(id),
    target_id VARCHAR NOT NULL REFERENCES devices(id),
    type VARCHAR NOT NULL,         -- LinkType enum values
    status VARCHAR NOT NULL DEFAULT 'up'
);

CREATE TABLE alarms (
    id VARCHAR PRIMARY KEY,
    device_id VARCHAR NOT NULL REFERENCES devices(id),
    alarm_type VARCHAR NOT NULL,
    severity VARCHAR NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    cleared BOOLEAN DEFAULT FALSE,
    description TEXT DEFAULT ''
);

CREATE TABLE alarm_storms (
    id VARCHAR PRIMARY KEY,
    alarm_ids TEXT[] NOT NULL,
    device_ids TEXT[] NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ
);
```

### Sarvesh tables

```sql
CREATE TABLE incidents (
    id VARCHAR PRIMARY KEY,
    storm_id VARCHAR NOT NULL REFERENCES alarm_storms(id),
    status VARCHAR NOT NULL DEFAULT 'investigating',
    alarm_count INTEGER NOT NULL,
    affected_device_count INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE TABLE candidates (
    id SERIAL PRIMARY KEY,
    incident_id VARCHAR NOT NULL REFERENCES incidents(id),
    device_id VARCHAR NOT NULL REFERENCES devices(id),
    device_name VARCHAR NOT NULL,
    device_type VARCHAR NOT NULL,
    rank INTEGER NOT NULL,
    score FLOAT NOT NULL,
    confidence FLOAT NOT NULL,
    signal_coverage FLOAT NOT NULL,
    signal_precision FLOAT NOT NULL,
    signal_time_first FLOAT NOT NULL,
    signal_silence FLOAT NOT NULL,
    signal_direct_evidence FLOAT NOT NULL,
    signal_change_correlation FLOAT NOT NULL
);

CREATE TABLE timeline_events (
    id VARCHAR PRIMARY KEY,
    incident_id VARCHAR NOT NULL REFERENCES incidents(id),
    event_type VARCHAR NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'
);
```

### Pradyumna tables

```sql
CREATE TABLE explanations (
    id SERIAL PRIMARY KEY,
    incident_id VARCHAR NOT NULL REFERENCES incidents(id),
    text TEXT NOT NULL,
    sources TEXT[] DEFAULT '{}',
    model VARCHAR NOT NULL,
    latency_ms INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ticket_drafts (
    id SERIAL PRIMARY KEY,
    incident_id VARCHAR NOT NULL REFERENCES incidents(id),
    title VARCHAR NOT NULL,
    description TEXT NOT NULL,
    impact VARCHAR NOT NULL,
    urgency VARCHAR NOT NULL,
    affected_cis TEXT[] DEFAULT '{}',
    recommended_actions TEXT[] DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Aditya tables

```sql
CREATE TABLE scenarios (
    id VARCHAR PRIMARY KEY,
    name VARCHAR NOT NULL,
    category VARCHAR NOT NULL,
    description TEXT NOT NULL,
    difficulty VARCHAR NOT NULL DEFAULT 'medium',
    topology_override JSONB,
    faults JSONB NOT NULL,
    ground_truth TEXT[] NOT NULL
);

CREATE TABLE scenario_results (
    id SERIAL PRIMARY KEY,
    scenario_id VARCHAR NOT NULL REFERENCES scenarios(id),
    top1_match BOOLEAN NOT NULL,
    top3_match BOOLEAN NOT NULL,
    mrr FLOAT NOT NULL,
    confidence FLOAT NOT NULL,
    time_ms INTEGER NOT NULL,
    candidates JSONB NOT NULL,
    run_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Shared frontend components

### Components Arnav built (others import from)

```typescript
// components/war-room/TopologyGraph.tsx
// Reusable topology graph with React Flow — Sarvesh and Aditya can import this.
// DeviceNode (custom node) is defined inline in this file.
// Uses hardcoded hex colors (not CSS vars) because React Flow SVG canvas
// doesn't support CSS custom properties.
interface TopologyGraphProps {
  topology: Topology | null;
  loading: boolean;
  selectedDevice?: string | null;      // highlights and pans to this device
}

// components/Layout.tsx
// 64px left sidebar nav with React Router NavLink icons + Outlet.
// All pages render inside this layout via the router.
// Nav items: War Room (/), Incidents (/incidents), Scenarios (/scenarios), Settings (/settings)

// hooks/useAlarmWebSocket.ts
// Single hook for both alarm and metrics WebSocket streams.
// Auto-reconnects every 5s on disconnect.
interface UseAlarmWebSocketOptions {
  onNewAlarm?: (alarm: Alarm) => void;
  onAlarmCleared?: (alarmId: string) => void;
  onStormDetected?: (storm: AlarmStorm) => void;
  onMetricsUpdate?: (metrics: DashboardMetrics) => void;
  enabled?: boolean;
}

// lib/utils.ts — shared helpers
function formatDuration(seconds: number): string;   // e.g. "12m 34s"
function relativeTime(isoString: string): string;    // e.g. "2m ago"
function severityColor(severity: AlarmSeverity): string; // CSS var string
function severityBg(severity: AlarmSeverity): string;    // CSS var string
```

**Note for Sarvesh and Aditya:** There are no separate `Badge.tsx` or `KpiCard.tsx`
shared components. Severity badges and KPI cards are built inline in their parent
components (see `ActiveIncidents.tsx` and `KpiStrip.tsx` for patterns). Build your
own badge/card patterns using the design system CSS tokens from `index.css`.

### Components Pradyumna builds (others import from)

```typescript
// components/shared/AiBadge.tsx — small "AI" pill marker
interface AiBadgeProps {
  className?: string;
}

// components/shared/AiBorder.tsx — wrapper with violet left border
interface AiBorderProps {
  children: React.ReactNode;
  className?: string;
}

// components/shared/ConfidenceBar.tsx — small horizontal confidence indicator
interface ConfidenceBarProps {
  value: number;  // 0-1
  className?: string;
}

// components/copilot/CopilotPanel.tsx — the slide-out panel
// Sarvesh renders this inside IncidentDetail.tsx
interface CopilotPanelProps {
  incidentId: string;
  isOpen: boolean;
  onClose: () => void;
}
```

---

## Integration guide

### Sarvesh → integrates with Arnav's work

Arnav will have completed:
- Topology API (`/api/topology`, `/api/topology/subgraph`)
- Alarm API (`/api/alarms`, `/api/alarms/storms`)
- `TopologyGraph` component
- `Badge`, `KpiCard` components
- `useWebSocket` hook
- App shell + routing

**Sarvesh uses:**
- Import `topologyApi.getSubgraph()` to get the subgraph around an incident
- Import `alarmsApi` to fetch alarms for the storm
- Import `<TopologyGraph>` component for the incident subgraph view — pass
  `highlightedDeviceIds` to focus on affected nodes
- Import `<Badge>` for severity/status badges
- Add your routes to `App.tsx` and your router to `router.py`
- Add `incidentsApi` to `api.ts`
- Create your types in `src/types/incident.ts`

### Pradyumna → integrates with Arnav + Sarvesh's work

Arnav and Sarvesh will have completed everything above plus:
- Incident API (`/api/incidents/{id}`)
- `Incident`, `Candidate`, `SignalScores` types
- `IncidentDetail.tsx` page

**Pradyumna uses:**
- Import `Incident`, `Candidate` types from `types/incident.ts`
- Build `<CopilotPanel>` component that accepts `incidentId` prop
- Sarvesh's `IncidentDetail.tsx` will have a placeholder for the copilot toggle.
  Pradyumna adds the actual `<CopilotPanel>` render. If the placeholder isn't there,
  add a toggle button in the incident header (right side) and conditionally render
  `<CopilotPanel>` with an `isOpen` state.
- Add `copilotApi` to `api.ts`
- Create your types in `src/types/copilot.ts`
- Build `AiBadge`, `AiBorder`, `ConfidenceBar` as shared components

### Aditya → integrates with Arnav + Sarvesh's work

**Aditya uses:**
- Import `topologyApi.getTopology()` for scenario topology previews
- Import `<TopologyGraph>` with `interactive={false}` for scenario previews
- Import `Candidate` type from `types/incident.ts` (ScenarioResult includes candidates)
- Import `<Badge>` for status indicators
- The scenario runner backend calls Sarvesh's `rca_engine` service directly
  (Python import, not HTTP). Import and call:
  ```python
  from app.services.rca_engine import analyze_storm
  # analyze_storm(topology, alarms) → list[Candidate]
  ```
- Add `scenariosApi` and `evaluationApi` to `api.ts`
- Add your routes to `App.tsx` and your routers to `router.py`

---

## Root-cause engine interface (Sarvesh builds, Aditya calls)

This is the critical internal API between Features B and D.

```python
# app/services/rca_engine.py

def analyze_storm(
    topology: nx.Graph,         # NetworkX graph with device/link attributes
    alarms: list[Alarm],        # active alarms in this storm
    maintenance_devices: list[str] = [],  # device IDs in maintenance
    recent_changes: list[dict] = [],      # [{device_id, change_type, timestamp}]
) -> list[Candidate]:
    """
    Run root-cause analysis on an alarm storm.

    Returns candidates sorted by score (highest first).
    Each candidate has rank, score, confidence, and signal breakdown.

    Score formula: 0.30*C + 0.15*P + 0.15*T + 0.10*S + 0.20*E + 0.10*K

    If top candidate confidence < 0.70, the caller should escalate.
    """
    ...
```

Aditya's `scenario_runner.py` calls this function directly:
```python
from app.services.rca_engine import analyze_storm

def run_scenario(scenario: Scenario, topology: nx.Graph) -> ScenarioResult:
    # 1. Inject faults into a copy of the topology
    # 2. Generate synthetic alarms from fault spec
    # 3. Call analyze_storm()
    # 4. Compare result to ground_truth
    # 5. Return ScenarioResult
    ...
```

---

## Conventions

### Backend
- All files start with ABOUTME comment (2 lines)
- Use `async def` for all route handlers
- Use dependency injection for DB session: `db: AsyncSession = Depends(get_db)`
- API prefix: all routes under `/api`
- Error responses: raise `HTTPException` with matching `ErrorResponse` body

### Frontend
- All files start with ABOUTME comment (2 lines)
- Use functional components only
- Hooks for data fetching (`useQuery` pattern or simple `useEffect` + state)
- Tailwind for styling — use CSS custom properties from design system
- All API calls through `src/lib/api.ts`, never raw `fetch`
- All types from `src/types/`, never inline type definitions for API data

### Naming
- Python: `snake_case` everywhere (files, functions, variables, JSON keys)
- TypeScript: `PascalCase` for components/types, `camelCase` for functions/variables
- JSON responses: `snake_case` keys (FastAPI default)
- CSS variables: `--kebab-case`
- File names: `kebab-case.ts` for utils, `PascalCase.tsx` for components

### Git — Branching strategy

```
main
 └── integration
      ├── dev/arnav
      ├── dev/sarvesh
      ├── dev/pradyumna
      └── dev/aditya
```

- **Each dev works on their `dev/<name>` branch** — never commit directly
  to `integration` or `main`
- Devs may create sub-branches off their own branch for individual tasks
  (e.g., `dev/arnav/topology-api`), then merge back into `dev/arnav`
- **Merge direction:** `dev/<name>` → `integration` only
- **DO NOT touch the `main` branch.** No merges to `main`, no pushes to `main`,
  no pulls from `main`. All work flows through `integration`. The `main` branch
  will only be updated when the team lead explicitly merges `integration` into it.
- When merging into `integration`, resolve any conflicts on your dev branch
  first by merging `integration` into `dev/<name>`, fixing conflicts, then
  merging `dev/<name>` into `integration`
- Before starting work, always pull latest:
  ```bash
  git checkout dev/<your-name>
  git pull origin dev/<your-name>
  git merge origin/integration    # get other devs' merged work
  ```
- Each dev works on their own files — merge conflicts should be near-zero
- Commit frequently with descriptive messages
- Shared files (`App.tsx`, `api.ts`, `router.py`): only add at the end

---

## Sarvesh note: Copilot panel integration point

When building `IncidentDetail.tsx`, include this placeholder for Pradyumna:

```tsx
// In IncidentDetail.tsx — Sarvesh adds this

import { useState } from "react";
// Pradyumna will provide CopilotPanel:
// import { CopilotPanel } from "@/components/copilot/CopilotPanel";

export function IncidentDetail() {
  const [copilotOpen, setCopilotOpen] = useState(false);

  return (
    <div>
      {/* ... incident header ... */}
      {/* Copilot toggle button in header */}
      <button onClick={() => setCopilotOpen(!copilotOpen)}>
        AI Copilot
      </button>

      {/* ... main content ... */}

      {/* Pradyumna replaces this with the real CopilotPanel */}
      {copilotOpen && (
        <div className="fixed right-0 top-0 h-full w-[440px] bg-surface border-l border-ai">
          {/* Placeholder: CopilotPanel goes here */}
          {/* <CopilotPanel incidentId={id} isOpen={copilotOpen} onClose={() => setCopilotOpen(false)} /> */}
        </div>
      )}
    </div>
  );
}
```
