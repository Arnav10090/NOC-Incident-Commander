# NOC Incident Commander — Feature Plan

## Project overview

AI-assisted root-cause analysis for telecom alarm storms. A graph-based
deterministic engine scores candidate root causes using six weighted signals
over the network topology. The LLM layer handles explanation, severity
assessment, and ticket drafting — never root-cause decisions. Every action
requires human approval.

## Architecture layers

```
┌─────────────────────────────────────────────────────────────┐
│  React 18 + TypeScript + Vite                               │
│  shadcn/ui · Tailwind · React Flow · ECharts · Framer Motion│
├─────────────────────────────────────────────────────────────┤
│  FastAPI (Python 3.12)                                      │
│  REST endpoints · WebSocket streaming · Background tasks     │
├──────────────┬──────────────┬───────────────────────────────┤
│ Topology     │ Root-Cause   │ LLM Workflow                  │
│ NetworkX     │ 6-signal     │ LangGraph + Portkey           │
│ graph store  │ scorer       │ explanation · severity · SNOW  │
├──────────────┴──────────────┴───────────────────────────────┤
│  PostgreSQL + pgvector · Docker Compose                     │
└─────────────────────────────────────────────────────────────┘
```

## Shared foundation (before features start)

One developer (or pair) sets this up first. Everything else blocks on it.

| Deliverable                | Detail                                                       |
|----------------------------|--------------------------------------------------------------|
| **Repo scaffold**          | Monorepo: `backend/`, `frontend/`, `docker/`, `scenarios/`   |
| **Docker Compose**         | PostgreSQL 16 + pgvector, FastAPI dev server, Vite dev server |
| **FastAPI app shell**      | CORS, error handling, health check, logging, OpenAPI docs    |
| **React app shell**        | Vite + TS, Tailwind + shadcn/ui setup, routing, theme, layout|
| **Shared Pydantic models** | `Device`, `Link`, `Alarm`, `Incident`, `Candidate` schemas  |
| **Database migrations**    | Alembic setup, initial schema for topology + alarms          |
| **CI**                     | Lint (ruff), type check (pyright), gitleaks, pytest, vitest  |
| **API client**             | Frontend axios/fetch wrapper with types matching backend      |

---

## Feature breakdown

### Feature A — Topology & Live Monitoring

**Owner:** Developer 1
**Screens:** War Room dashboard

The foundation layer. Everything about the network graph, alarm ingestion,
and the main operations dashboard.

#### Backend

| Component                  | Detail                                                       |
|----------------------------|--------------------------------------------------------------|
| Topology data model        | Devices (router, switch, OLT, server, power-feed, duct), links (physical, logical, power, shared-risk), shared-resource nodes. Stored as NetworkX graph, persisted to PostgreSQL. |
| Topology generator         | Synthetic topology builder: hub-and-spoke with ring backbone, 50–200 nodes, configurable. Generates realistic telco/utility topologies with redundant paths and shared risk groups. |
| Topology API               | `GET /topology` (full graph), `GET /topology/devices/{id}`, `GET /topology/subgraph?center={id}&hops=2` |
| Alarm ingestion            | `POST /alarms` (TMF642-style), batch + single. Deduplication by (device, type, 60s window). Severity mapping (Critical/Major/Minor/Warning). |
| Alarm cleaning             | Suppress flapping (>3 clear/raise cycles in 5 min). Correlate child alarms to parent device. |
| WebSocket streaming        | `WS /api/ws/alarms` — real-time alarm feed to frontend. `WS /api/ws/metrics` — dashboard KPI updates. |
| Dashboard metrics API      | `GET /metrics/dashboard` — active alarm count, active storms, affected services, mean time since storm start, alarm rate (last hour sparkline data). |

#### Frontend — War Room

| Region      | Component                                                             |
|-------------|-----------------------------------------------------------------------|
| Top bar     | KPI strip: active storms, total alarms, affected services, alarm rate sparkline, current MTTR. Each KPI is a card with trend indicator. |
| Left panel  | Live alarm feed: scrolling list, severity badge, device name, timestamp, alarm type. Click to highlight on graph. Filter by severity, device type. |
| Center      | Interactive topology graph (React Flow with custom nodes). Devices as styled nodes with status ring. Links as edges with type styling. Alarm state shown as pulsing colored ring. Zoom, pan, fit-to-view. |
| Right panel | Active incidents list (cards). Quick actions: acknowledge, silence, group. |
| Bottom      | Alarm rate timeline (ECharts area chart, last 60 min, 1-min buckets).  |

#### Tests

- Topology generator produces valid connected graph with expected node/edge counts
- Alarm dedup correctly suppresses duplicates within window
- Flapping suppression activates at threshold
- WebSocket streams alarms to connected clients
- Dashboard metrics API returns correct aggregations

#### Dependencies

None — this is the foundation.

**Blocks:** Features B, C, D all depend on topology and alarm data.

---

### Feature B — Root-Cause Analysis Engine & Investigation

**Owner:** Developer 2
**Screens:** Incident & Approval

The core intelligence. The deterministic graph-based engine that scores
candidate root causes and the investigation UX where engineers review
and approve results.

#### Backend

| Component                  | Detail                                                       |
|----------------------------|--------------------------------------------------------------|
| Candidate generator        | From the set of alarming devices + their upstream devices (via BFS), generate candidate root causes. Include silent devices (neighbors of alarming devices that aren't reporting). |
| Six-signal scorer          | For each candidate *c*, compute: `score(c) = 0.30×C + 0.15×P + 0.15×T + 0.10×S + 0.20×E + 0.10×K`. **C** (Coverage): fraction of alarming devices reachable from *c*. **P** (Precision): 1 − (reachable-but-healthy / total-reachable). **T** (Time-first): 1 if *c*'s alarm is earliest, decaying by seconds. **S** (Silence): 1 if *c* has no alarm but should (silent failure). **E** (Direct Evidence): 1 if *c*'s own alarm directly indicates fault (e.g., "port down"). **K** (Change): 1 if a recent change (config push, firmware) correlates with *c*. |
| BFS reachability           | Simulate failure at candidate: remove candidate from graph, compute which devices lose all paths to upstream. Compare with actual alarming set. Handles backup/redundant paths. |
| Greedy set cover           | For multi-fault: iteratively pick the candidate that explains the most unexplained alarms. Stop when coverage ≥ 95% or no candidate adds ≥ 5% coverage. |
| Confidence scoring         | Raw confidence from top candidate's score + gap to second candidate. Isotonic regression calibration using historical scenario outcomes. Below 0.70 → auto-escalate, do not guess. |
| Maintenance filter         | If a candidate device is in a maintenance window AND no dependency path exists from it to alarming devices, suppress it as decoy. |
| Incident API               | `POST /incidents` (create from alarm storm). `GET /incidents/{id}` (with candidates, scores, signals). `POST /incidents/{id}/approve` / `/reject` / `/escalate`. `GET /incidents` (list with filters). |

#### Frontend — Incident & Approval

| Region        | Component                                                           |
|---------------|---------------------------------------------------------------------|
| Header        | Incident banner: storm ID, severity badge, start time, duration, status (Investigating / Awaiting Approval / Approved / Escalated). |
| Left panel    | Candidate ranking: ordered cards showing rank, device name, score (large bold number), confidence badge. Selected candidate highlighted. Click to inspect. |
| Center        | Topology subgraph (React Flow): only the relevant portion of the network. Root cause candidate highlighted with strong glow. Affected devices in alarm color. Healthy devices dimmed. Edges show reachability. |
| Right panel   | Signal breakdown for selected candidate: horizontal bar chart showing each of the 6 signals with score and weight. Overall score and confidence at top. |
| Bottom        | Incident timeline: horizontal timeline showing alarm arrival order, storm detection, analysis start/end, and approval events. |
| Actions       | Approve (green), Reject (red), Escalate (amber) buttons. Approve triggers downstream (ticket draft, notification). Reject returns to analysis. Escalate flags for senior engineer. |

#### Tests

- Scorer produces correct signal values for known topologies
- BFS reachability correctly identifies isolated devices when candidate removed
- Greedy set cover finds correct multi-fault root causes in test scenarios
- Confidence below 0.70 triggers escalation path
- Maintenance filter suppresses decoy candidates
- Incident state machine transitions correctly (investigating → approved / rejected / escalated)
- At least 25/30 test scenarios return correct root cause in top-3

#### Dependencies

**Requires:** Feature A (topology graph, alarm data)
**Blocks:** Feature C (LLM needs root-cause results to explain), Feature D (evaluation needs engine to test)

---

### Feature C — AI Copilot & Automation

**Owner:** Developer 3
**Screens:** AI Copilot panel (accessible from Incident view)

The LLM-powered layer. Explanation generation, severity assessment,
ServiceNow ticket drafting, runbook retrieval. The LLM never makes
root-cause decisions — it only explains and assists.

#### Backend

| Component                  | Detail                                                       |
|----------------------------|--------------------------------------------------------------|
| Portkey gateway            | LLM gateway configuration. Model routing, fallback, rate limiting, cost tracking. Environment-based API key management. |
| LangGraph workflow         | Multi-step workflow: (1) Gather context → (2) Generate explanation → (3) Assess severity → (4) Draft ticket → (5) Retrieve runbook → (6) Human approval gate. Each step has validators. |
| Explanation generator      | Takes: root-cause candidate, signal scores, topology subgraph, alarm list. Produces: natural language RCA summary (what failed, why we think so, what's affected, what to do). Cites specific signals and evidence. |
| Severity assessor          | Takes: root-cause, affected device count, service impact. Produces: P1–P4 severity with reasoning. Cross-checks against alarm severity distribution. |
| Ticket drafter             | Generates ServiceNow-format incident ticket: title, description, impact, urgency, affected CIs, root cause summary, recommended actions. Editable before submission. |
| Runbook retriever          | pgvector similarity search over runbook embeddings. Takes: device type + fault type. Returns: top-3 relevant runbook excerpts with relevance score. |
| Response validators        | (1) Hallucination guard: explanation must only reference devices/alarms actually in the incident. (2) Format validator: ticket matches schema. (3) Confidence guard: LLM confidence below threshold flags response for review. (4) Token budget: cap response length. |
| Copilot API                | `POST /copilot/explain/{incident_id}` → explanation. `POST /copilot/ticket/{incident_id}` → draft ticket. `GET /copilot/runbooks?device_type=X&fault_type=Y` → runbook suggestions. `POST /copilot/chat/{incident_id}` → follow-up Q&A about the incident. |

#### Frontend — AI Copilot Panel

| Region        | Component                                                           |
|---------------|---------------------------------------------------------------------|
| Panel layout  | Slide-out panel from the right edge, 400–480px wide. Toggleable from Incident view. Semi-transparent backdrop when open. |
| Explanation    | Rendered markdown with highlighted device names (linked to topology), signal citations, and a "Sources" accordion showing which data points informed the explanation. |
| Severity       | Severity badge (P1–P4) with one-line AI reasoning. Editable: engineer can override before approval. |
| Ticket preview | ServiceNow ticket card: formatted fields, inline editing, "Copy to clipboard" and "Send to ServiceNow" (mocked for demo) buttons. |
| Runbooks       | Expandable cards for top-3 runbook matches. Relevance score badge. Excerpt preview with "View full runbook" link. |
| Chat           | Minimal chat interface at bottom of panel. Engineer can ask follow-up questions about the incident ("Why not device X?", "What if link Y was the cause?"). Streamed responses. |
| AI indicators  | Throughout the app (not just this panel): confidence badges on AI-generated content, "AI-generated" labels, model name + latency shown in footer of AI content. |

#### Tests

- Explanation references only devices present in the incident
- Hallucination guard catches fabricated device names
- Ticket draft matches ServiceNow schema
- Runbook retriever returns relevant results for known device/fault pairs
- Confidence guard triggers on low-confidence responses
- Token budget prevents runaway responses
- Workflow executes all steps in correct order
- Follow-up chat maintains incident context

#### Dependencies

**Requires:** Feature A (topology, alarms), Feature B (root-cause results, incident data)
**Can start early:** Portkey setup, LangGraph workflow skeleton, validator logic, UI scaffold

---

### Feature D — Scenario Lab & Evaluation

**Owner:** Developer 4
**Screens:** Scenario Lab, Evaluation & AI Controls dashboard

The testing and quality layer. 30 test scenarios with ground truth,
fault injection, evaluation metrics, and AI controls monitoring.

#### Backend

| Component                  | Detail                                                       |
|----------------------------|--------------------------------------------------------------|
| Scenario definitions       | 30 scenarios in YAML/JSON: each specifies a topology, a fault injection (which device(s) fail, what alarms fire), and ground truth (correct root cause). Covers: single fault, multi-fault, silent failure, maintenance decoy, backup path, shared risk group, cascading failure, link vs switch ambiguity. |
| Fault injector             | `POST /scenarios/{id}/inject` — loads a scenario's topology, injects the specified alarms into the system, records ground truth. Can also inject into the live topology for ad-hoc testing. |
| Scenario runner            | `POST /scenarios/{id}/run` — injects faults, runs root-cause engine, compares result to ground truth. Returns: match (exact/top-3/miss), confidence, signals, time taken. `POST /scenarios/run-all` — batch run all 30. |
| Evaluation engine          | Computes from batch run: **Top-1 accuracy**, **Top-3 accuracy**, **MRR** (mean reciprocal rank), **Precision/Recall** per fault type, **MTTR** (mean time to root cause), **Calibration error** (predicted confidence vs actual accuracy). Comparison against baselines: random guess, most-connected heuristic, alarm-count heuristic. |
| AI controls monitor        | Tracks 7 controls: (1) Human approval gate active, (2) Confidence threshold enforced, (3) LLM never decides root cause, (4) Hallucination guard pass rate, (5) Explanation cites only real evidence, (6) Secrets not leaked in LLM calls, (7) Cost budget not exceeded. Each control has a pass/fail status and evidence. |
| Evaluation API             | `GET /scenarios` (list all). `GET /scenarios/{id}` (detail + last run). `POST /scenarios/{id}/run`. `POST /scenarios/run-all`. `GET /evaluation/summary` (aggregate metrics). `GET /evaluation/controls` (AI controls status). |

#### Frontend — Scenario Lab

| Region        | Component                                                           |
|---------------|---------------------------------------------------------------------|
| Left panel    | Scenario list: cards with scenario name, category tag (single-fault, multi-fault, silent, etc.), last run status (pass/fail/not-run), ground truth summary. Filter by category. |
| Center        | Selected scenario detail: topology preview (small React Flow graph), fault description, expected root cause, alarm list. |
| Right panel   | Run controls: "Run This Scenario" button, "Run All" button. Live progress indicator during batch run. |
| Results       | After run: result card showing engine output vs ground truth, match status, confidence, time. Signal breakdown for the engine's top candidate. |

#### Frontend — Evaluation & AI Controls

| Region        | Component                                                           |
|---------------|---------------------------------------------------------------------|
| Top           | Aggregate KPIs: Top-1 accuracy, Top-3 accuracy, MRR, mean MTTR. Large numbers with target comparison (e.g., "92% / target: 85%"). |
| Left          | Metrics charts (ECharts): accuracy by scenario category (grouped bar), confidence calibration curve (predicted vs actual), MTTR distribution (histogram). |
| Center        | Confusion-style matrix: scenarios × outcome (correct / top-3 / miss). Color-coded cells. Click to drill into scenario. |
| Right         | Comparison table: our engine vs random vs most-connected vs alarm-count. Each row is a metric, columns are methods. Our column highlighted. |
| Bottom        | AI Controls checklist: 7 cards, each showing control name, status (pass/fail), evidence summary, last checked timestamp. Overall compliance percentage. |

#### Tests

- All 30 scenarios have valid topology, alarms, and ground truth
- Fault injector correctly produces expected alarm pattern
- Scenario runner correctly compares engine output to ground truth
- Evaluation metrics compute correctly from known results
- AI controls correctly detect violations (inject a hallucination, verify guard catches it)
- Batch run completes within timeout

#### Dependencies

**Requires:** Feature A (topology, alarm schemas), Feature B (root-cause engine for running scenarios)
**Can start early:** Scenario YAML definitions, evaluation metric functions (pure, unit-testable), UI scaffold, AI controls definitions

---

## Dependency map

```
         ┌─────────────────────┐
         │   Shared Foundation  │
         │  repo · docker · CI  │
         │  schemas · app shell │
         └──────────┬──────────┘
                    │
         ┌──────────▼──────────┐
         │     Feature A        │
         │  Topology & Live     │
         │    Monitoring        │
         └──┬───────────────┬──┘
            │               │
   ┌────────▼────────┐     │
   │   Feature B      │     │
   │  Root-Cause      │     │
   │  Engine           │     │
   └──┬────────────┬──┘     │
      │            │         │
┌─────▼─────┐  ┌──▼─────────▼──┐
│ Feature C  │  │   Feature D    │
│ AI Copilot │  │ Scenario Lab & │
│            │  │  Evaluation    │
└────────────┘  └────────────────┘

C and D are independent of each other.
```

## Phased schedule

### Phase 0 — Foundation (all hands, ~half day)

Set up repo, Docker, app shells, shared schemas. Split it:
- Dev 1 (Feature A owner): Docker Compose + database + backend shell
- Dev 2 (Feature B owner): Pydantic schemas + Alembic migrations
- Dev 3 (Feature C owner): Portkey config + environment setup
- Dev 4 (Feature D owner): Frontend shell + routing + theme + layout

### Phase 1 — Parallel starts (~1.5 days)

Everyone starts their feature. A works end-to-end. B, C, D work on
the parts that don't require upstream dependencies yet.

| Developer | Works on                                                      |
|-----------|---------------------------------------------------------------|
| Dev 1 (A) | Topology generator, alarm ingestion, WebSocket, War Room UI  |
| Dev 2 (B) | Scoring algorithm (unit tests with mock topology), incident model |
| Dev 3 (C) | LangGraph workflow skeleton, validator logic, Copilot panel UI |
| Dev 4 (D) | 30 scenario YAML definitions, evaluation metric functions, Scenario Lab UI |

### Phase 2 — Integration (~1.5 days)

Feature A delivers topology + alarm APIs. B and D integrate with real data.

| Developer | Works on                                                      |
|-----------|---------------------------------------------------------------|
| Dev 1 (A) | Polish War Room, help others integrate with topology API     |
| Dev 2 (B) | Wire engine to real topology + alarms, incident API, Investigation UI |
| Dev 3 (C) | Wire LLM calls to Portkey, explanation against real candidates |
| Dev 4 (D) | Fault injector against real topology, scenario runner         |

### Phase 3 — Full integration + polish (~1 day)

All features connected. Focus on quality and demo readiness.

| Developer | Works on                                                      |
|-----------|---------------------------------------------------------------|
| Dev 1 (A) | End-to-end alarm storm → War Room → Incident flow            |
| Dev 2 (B) | Run all 30 scenarios, tune weights if needed                 |
| Dev 3 (C) | Explanation quality, ticket format, validators tuning        |
| Dev 4 (D) | Full evaluation run, AI controls verification, dashboard     |

### Phase 4 — Feature freeze + demo prep (~half day)

No new features. Bug fixes, polish, documentation, demo script.

---

## Key API contracts

These interfaces connect the features. Agree on these schemas early so
developers can build against them in parallel.

### Topology (A → all)

```
Device { id, name, type, lat?, lng?, status, metadata }
Link   { id, source_id, target_id, type, capacity?, status }
Graph  { devices: Device[], links: Link[] }
```

### Alarms (A → B, D)

```
Alarm {
  id, device_id, alarm_type, severity (critical|major|minor|warning),
  timestamp, cleared: bool, description, source
}
AlarmStorm { id, alarms: Alarm[], start_time, device_ids: string[] }
```

### Incident / Candidates (B → C, D)

```
Candidate {
  device_id, rank, score, confidence,
  signals: { coverage, precision, time_first, silence, direct_evidence, change }
}
Incident {
  id, storm_id, status (investigating|awaiting_approval|approved|rejected|escalated),
  candidates: Candidate[], top_candidate: Candidate,
  created_at, resolved_at?
}
```

### Copilot responses (C)

```
Explanation { incident_id, text: markdown, sources: string[], model, latency_ms }
TicketDraft { title, description, impact, urgency, affected_cis, actions }
RunbookMatch { title, excerpt, relevance_score, source }
```

### Scenario / Evaluation (D)

```
Scenario {
  id, name, category, topology_override?, faults: FaultSpec[],
  ground_truth: { root_causes: string[] }, description
}
EvalResult {
  scenario_id, top1_match: bool, top3_match: bool,
  mrr: float, confidence: float, time_ms: int
}
EvalSummary {
  top1_accuracy, top3_accuracy, mean_mrr, mean_mttr,
  calibration_error, by_category: { [cat]: metrics }
}
```

---

## Definition of done (per feature)

- [ ] All backend endpoints implemented and tested
- [ ] Frontend screen complete with real data (or realistic mock for blocked deps)
- [ ] Error states handled (loading, empty, error)
- [ ] Works in Docker Compose (not just local dev)
- [ ] No type errors (pyright + tsc)
- [ ] No lint warnings (ruff + eslint)
- [ ] Tests pass, coverage on critical paths
- [ ] Looks good on 1920×1080 (demo screen)
