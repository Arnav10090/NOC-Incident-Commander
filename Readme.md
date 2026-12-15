<p align="center">
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/NetworkX-Graph_Engine-orange?style=for-the-badge" alt="NetworkX">
  <img src="https://img.shields.io/badge/LangGraph-AI_Workflow-blueviolet?style=for-the-badge" alt="LangGraph">
</p>

<h1 align="center">NOC Incident Commander</h1>

<p align="center">
  <strong>AI-Assisted Root-Cause Analysis for Telecom Alarm Storms</strong>
</p>

<p align="center">
  When thousands of alarms fire across a telecom network in seconds, finding the
  root cause is like finding a needle in a haystack — while the haystack is on fire.<br>
  <strong>NOC Incident Commander</strong> turns alarm chaos into ranked, explainable
  root-cause candidates in under 2 seconds.
</p>

<p align="center">
  <em>Built for Perficient India's AI Buildathon 2026 (Idea2Impact) by Team ImpactX</em>
</p>

---

## The Problem

Telecom Network Operations Centers (NOCs) face **alarm storms** — cascading
failures where a single root cause triggers hundreds of downstream alarms
across interconnected devices. Engineers must manually sift through these
alarms, trace topology dependencies, and identify the actual fault.

| Today's Reality | With NOC Incident Commander |
|---|---|
| 45+ minutes to identify root cause | **< 2 seconds** for ranked candidates |
| Manual alarm correlation across spreadsheets | Automated 6-signal graph analysis |
| "I think it's this router" (gut feeling) | Confidence-scored candidates with evidence |
| Copy-paste into ServiceNow tickets | AI-drafted tickets with affected CIs |
| No learning from past incidents | 30-scenario evaluation suite with baselines |

---

## How It Works

### The 6-Signal Scoring Engine

NOC Incident Commander uses a **deterministic, graph-based** approach — not
an LLM — to identify root causes. Each candidate device is scored across
six weighted signals:

```
score(candidate) = 0.30 x Coverage
                 + 0.20 x Direct Evidence
                 + 0.15 x Precision
                 + 0.15 x Time-First
                 + 0.10 x Silence
                 + 0.10 x Change Correlation
```

| Signal | Weight | What It Measures |
|--------|--------|------------------|
| **Coverage** | 30% | What fraction of alarming devices are downstream of this candidate? |
| **Direct Evidence** | 20% | Does this device have a direct fault alarm (link_down, power_failure)? |
| **Precision** | 15% | How tightly does the candidate's failure zone match the actual alarm zone? |
| **Time-First** | 15% | Was this device's alarm the earliest in the storm? |
| **Silence** | 10% | Is this device silent (no alarm) but adjacent to alarming devices? |
| **Change Correlation** | 10% | Was there a recent config/firmware change on this device? |

### Key Design Decisions

- **Deterministic core, AI assist** — The root-cause decision is never made by
  an LLM. The scoring engine uses graph algorithms (BFS reachability, greedy
  set cover) over the network topology. The LLM layer only explains results,
  assesses severity, and drafts tickets.

- **Human approval gate** — Nothing is executed without an engineer's explicit
  approval. Confidence below 70% triggers automatic escalation.

- **Multi-fault detection** — When one root cause can't explain all alarms,
  greedy set cover iteratively finds the minimum set of faults.

- **Silent failure detection** — Devices that stop communicating (no alarm)
  are identified through the silence signal and neighbor analysis.

---

## Architecture

```
                           ┌──────────────────────────────────────────────┐
                           │            React 18 + TypeScript             │
                           │  shadcn/ui  Tailwind  React Flow  ECharts   │
                           │         Framer Motion  Lucide Icons          │
                           └──────────────────┬───────────────────────────┘
                                              │ REST + WebSocket
                           ┌──────────────────▼───────────────────────────┐
                           │            FastAPI (Python 3.12)             │
                           │     REST endpoints  WebSocket streaming      │
                           ├────────────┬─────────────┬───────────────────┤
                           │  Topology  │  Root-Cause  │   LLM Workflow   │
                           │  NetworkX  │  6-Signal    │   LangGraph +    │
                           │  graph     │  Scorer +    │   Portkey        │
                           │  engine    │  BFS + Set   │   (explain,      │
                           │            │  Cover       │   severity,      │
                           │            │              │   ticket draft)  │
                           ├────────────┴─────────────┴───────────────────┤
                           │      PostgreSQL 16 + pgvector                │
                           │              Docker Compose                  │
                           └──────────────────────────────────────────────┘
```

### Data Flow

```mermaid
graph LR
    A[Alarm Ingestion] -->|dedup + flap filter| B[Storm Detection]
    B -->|>5 alarms, >3 devices, 60s| C[RCA Engine]
    C -->|6-signal scoring| D[Ranked Candidates]
    D -->|confidence >= 0.70| E[Awaiting Approval]
    D -->|confidence < 0.70| F[Auto-Escalate]
    E -->|engineer approves| G[AI Copilot]
    G --> H[Explanation + Severity + Ticket Draft]
```

---

## Features

### War Room — Live Network Monitoring

Real-time topology visualization with alarm overlay, storm detection, and
KPI dashboard. Interactive graph powered by React Flow with animated alarm
propagation.

<details>
<summary>View UI Mockup</summary>

![War Room](docs/ui-mockups/01%20%C2%B7%20War%20Room.png)

</details>

### Incident Investigation & Approval

Ranked root-cause candidates with full signal breakdown, interactive
topology subgraph focused on the incident zone, timeline of events,
and one-click approve / reject / escalate actions.

<details>
<summary>View UI Mockup</summary>

![Incident & Approval](docs/ui-mockups/02%20%C2%B7%20Incident%20%26%20Approval.png)

</details>

### AI Copilot

LLM-powered (via Portkey + LangGraph) explanation panel that generates
natural language root-cause explanations, P1-P4 severity assessments,
ServiceNow ticket drafts, relevant runbook retrieval, and follow-up Q&A.
Every AI output is validated by 4 guards: hallucination, format, confidence,
and token budget.

### Scenario Lab & Evaluation

30 test scenarios across 8 categories (single-fault, multi-fault, silent
failure, maintenance decoy, backup path, shared risk, cascading, ambiguous).
Run the full suite to get accuracy metrics, compare against baselines,
and monitor 7 AI safety controls.

<details>
<summary>View UI Mockups</summary>

![Scenario Lab](docs/ui-mockups/03%20%C2%B7%20Scenario%20Lab.png)

![Evaluation & AI Controls](docs/ui-mockups/04%20%C2%B7%20Evaluation%20%26%20AI%20Controls.png)

</details>

---

## 7 AI Safety Controls

| # | Control | Description |
|---|---------|-------------|
| 1 | **Human Approval Gate** | Every action requires engineer approval before execution |
| 2 | **Confidence Threshold** | Scores below 0.70 trigger escalation, never auto-resolution |
| 3 | **LLM Decision Boundary** | LLM generates explanations only; root-cause decisions are deterministic |
| 4 | **Hallucination Guard** | All AI explanations validated against actual incident data |
| 5 | **Evidence Grounding** | Explanations cite only real devices, alarms, and signals |
| 6 | **Secret Protection** | No credentials or sensitive data passed to LLM context |
| 7 | **Cost Budget** | LLM usage tracked and bounded via Portkey |

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React 18, TypeScript, Vite | SPA framework |
| | Tailwind CSS v4 | Design system (dark-only, custom CSS tokens) |
| | React Flow | Interactive topology graph |
| | Apache ECharts | Charts and metrics visualization |
| | Framer Motion | Animations and transitions |
| **Backend** | Python 3.12, FastAPI | REST API + WebSocket server |
| | NetworkX | Graph algorithms (BFS, reachability, set cover) |
| | SQLAlchemy 2.0 (async) | ORM with async PostgreSQL |
| | Alembic | Database migrations |
| **AI Layer** | LangGraph | Multi-step LLM workflow orchestration |
| | Portkey | LLM gateway (routing, cost tracking, fallbacks) |
| | pgvector | Runbook similarity search |
| **Infrastructure** | PostgreSQL 16 + pgvector | Primary database |
| | Docker Compose | Local development environment |

---

## Getting Started

### Prerequisites

- Docker and Docker Compose
- Python 3.12+
- Node.js 20+
- Git

### Setup (Recommended: Docker + local frontend)

```bash
# Clone the repository
git clone https://github.com/your-org/NOC_Incident_Commander.git
cd NOC_Incident_Commander

# Start database + backend API in Docker
docker compose -f docker/docker-compose.yml up -d db api

# Generate the network topology (66 devices)
# Wait ~5s for the API to start, then:
curl -X POST http://localhost:8000/api/topology/generate
# Or in PowerShell: Invoke-RestMethod -Method POST http://localhost:8000/api/topology/generate

# Frontend setup (run locally for instant HMR)
cd frontend
npm install
npm run dev
# Open http://localhost:5173 in your browser
```

The Vite dev server proxies `/api` requests to the backend at `localhost:8000`,
so the frontend works without any environment variable configuration.

### Alternative: Full Docker setup

```bash
# Start everything in Docker (database + API + frontend)
docker compose -f docker/docker-compose.yml up -d

# Generate topology
curl -X POST http://localhost:8000/api/topology/generate

# Open http://localhost:5173
```

### Environment Variables

Create a `.env` file in `docker/` (for Docker Compose) or `backend/` (for local dev):

```env
DATABASE_URL=postgresql+asyncpg://noc:noc_dev@db:5432/noc    # Docker
# DATABASE_URL=postgresql+asyncpg://noc:noc_dev@localhost:5432/noc  # Local
PORTKEY_API_KEY=your_portkey_key        # Optional: only for AI Copilot
ANTHROPIC_API_KEY=your_anthropic_key    # Optional: only for AI Copilot
```

When `PORTKEY_API_KEY` is empty, all LLM endpoints return deterministic mock
responses — the app works without any API keys.

### Running Tests

```bash
# Create the test database (one-time setup)
docker exec docker-db-1 psql -U noc -c "CREATE DATABASE noc_test;"

# Run backend tests
cd backend
pytest -v                              # All tests (231 across all features)
pytest tests/test_rca_engine.py -v     # Specific test file
pytest --cov=app --cov-report=term     # With coverage

# Frontend type-check
cd frontend
npx tsc --noEmit                       # Zero errors expected
npx vite build                         # Production build check
```

### Generating a Topology

```bash
# After the API server is running:
curl -X POST http://localhost:8000/api/topology/generate

# Verify: should return 66 devices
curl http://localhost:8000/api/topology | python -c "import json,sys; d=json.load(sys.stdin); print(f'{len(d[\"devices\"])} devices, {len(d[\"links\"])} links')"
```

---

## Project Structure

```
NOC_Incident_Commander/
├── backend/
│   ├── app/
│   │   ├── api/              # Route handlers (topology, alarms, incidents, copilot, scenarios)
│   │   ├── models/           # SQLAlchemy ORM models
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # Business logic (RCA engine, alarm processor, LLM workflow)
│   │   ├── main.py           # FastAPI application entry
│   │   ├── config.py         # Environment configuration
│   │   └── database.py       # Database connection
│   ├── migrations/           # Alembic database migrations
│   └── tests/                # pytest test suite
├── frontend/
│   └── src/
│       ├── components/       # React components (topology, incident, copilot, evaluation)
│       ├── pages/            # Page-level components (WarRoom, IncidentDetail, ScenarioLab)
│       ├── hooks/            # Custom React hooks (useWebSocket, useTopology, useAlarms)
│       ├── types/            # TypeScript type definitions
│       └── lib/              # Shared utilities (API client)
├── scenarios/                # 30 YAML test scenario definitions
├── docker/                   # Docker Compose configuration
├── docs/                     # UI mockups and documentation
├── Backend-prompts/          # Backend implementation prompts (per developer)
├── Frontend-prompts/         # Frontend design prompts (per developer)
├── CONTEXT.md                # Shared development contracts and schemas
└── PLAN.md                   # Feature plan and architecture
```

---

## API Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/topology` | Full network topology |
| `GET` | `/api/topology/subgraph` | Subgraph within N hops of a device |
| `POST` | `/api/alarms` | Ingest a new alarm |
| `GET` | `/api/alarms/storms` | List detected alarm storms |
| `GET` | `/api/metrics/dashboard` | Real-time dashboard metrics |
| `POST` | `/api/incidents` | Create incident from storm (triggers RCA) |
| `GET` | `/api/incidents/{id}` | Incident with ranked candidates |
| `POST` | `/api/incidents/{id}/approve` | Approve root-cause diagnosis |
| `POST` | `/api/copilot/explain/{id}` | AI explanation of root cause |
| `POST` | `/api/copilot/ticket/{id}` | Generate ServiceNow ticket draft |
| `POST` | `/api/scenarios/{id}/run` | Run a test scenario |
| `GET` | `/api/evaluation/summary` | Accuracy metrics across all scenarios |
| `GET` | `/api/evaluation/controls` | AI safety control status |
| `WS` | `/api/ws/alarms` | Real-time alarm stream |
| `WS` | `/api/ws/metrics` | Dashboard metrics stream (5s interval) |

---

## Evaluation Targets

| Metric | Target | Description |
|--------|--------|-------------|
| **Top-1 Accuracy** | > 83% (25/30) | Correct root cause ranked #1 |
| **Top-3 Accuracy** | > 93% (28/30) | Correct root cause in top 3 |
| **Mean Reciprocal Rank** | > 0.85 | Average of 1/rank of first correct answer |
| **Mean Time to Root Cause** | < 2 seconds | From storm detection to ranked candidates |
| **Calibration Error** | < 0.10 | Predicted confidence vs actual accuracy |

### Scenario Categories

| Category | Count | Tests |
|----------|-------|-------|
| Single Fault | 5 | Basic root-cause identification |
| Multi-Fault | 4 | Greedy set cover finds 2+ causes |
| Silent Failure | 3 | Detecting non-reporting devices |
| Maintenance Decoy | 3 | Filtering coincidental maintenance |
| Backup Path | 3 | Handling redundant network paths |
| Shared Risk | 3 | Power feeds and ducts affecting multiple devices |
| Cascading | 3 | Chain failures from one root cause |
| Ambiguous | 6 | Low confidence, equal candidates, noisy alarms |

---

## Team ImpactX

| Developer | Feature |
|-----------|---------|
| **Arnav Tiwari** | Feature A — Topology & Live Monitoring (foundation) |
| **Sarvesh** | Feature B — Root-Cause Analysis Engine |
| **Pradyumna** | Feature C — AI Copilot & Automation |
| **Aditya** | Feature D — Scenario Lab & Evaluation |

---

## License

This project was built for the Perficient India AI Buildathon 2026
(Idea2Impact). All data used is synthetic — no client systems, credentials,
or personal data are involved.
