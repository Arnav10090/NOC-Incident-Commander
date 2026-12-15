# Aditya — Frontend Session Prompt

Paste this into a fresh Claude Code session to build Feature D frontend.

---

## Instructions

You are building the **Scenario Lab** and **Evaluation & AI Controls** frontend screens for the NOC Incident Commander project. The backend is fully built and tested. The frontend project is scaffolded with the War Room (Feature A) already complete.

### Step 1: Read the project context

Read these files in order before writing any code:

1. `CONTEXT.md` — shared contracts, schemas, and build status (pay attention to Feature A's "Frontend deviations" and "Notes for all frontend developers" sections, and Feature D's backend schema deviations)
2. `Frontend-prompts/00-design-system.md` — colors, typography, spacing, component patterns
3. `Frontend-prompts/aditya-scenario-evaluation.md` — your screen design specs

### Step 2: Understand what already exists

The frontend project is at `frontend/`. It's React 18 + TypeScript + Vite with Tailwind CSS v4.

**Already built by Arnav (DO NOT modify these files):**

- `src/App.tsx` — BrowserRouter with routes. Your route `/scenarios` has a `<Placeholder />` element — replace it with your Scenario Lab page. You'll also need to ADD a `/evaluation` route.
- `src/components/Layout.tsx` — 64px sidebar nav with Outlet. Your pages render inside this automatically.
- `src/lib/api.ts` — API client. You need to ADD your `scenariosApi` and `evaluationApi` functions here (see below).
- `src/types/incident.ts` — `Candidate` type (ScenarioResult includes candidates) — import from here.
- `src/types/topology.ts` — `Topology` type (Scenario has topology_override).
- `src/types/alarm.ts` — `AlarmSeverity` type.
- `src/lib/utils.ts` — shared helpers.
- `src/index.css` — full design system CSS tokens on `:root`.
- `src/components/war-room/TopologyGraph.tsx` — Reusable topology graph. You can import this for scenario topology previews.

**Key technical details:**
- Tailwind CSS v4 (uses `@tailwindcss/vite` plugin, NO `tailwind.config.ts`)
- API calls use relative `/api` prefix — Vite proxies to backend at localhost:8000
- Design is dark-only (no light theme)
- All files must start with 2-line `// ABOUTME:` comments
- ECharts (`echarts-for-react`) is already installed — use it for charts
- Framer Motion, Lucide React are installed
- React Flow is installed — but CSS vars don't work in its SVG canvas (use hardcoded hex colors)

### Step 3: What you need to build

**Files to create:**

```
src/types/scenario.ts                              — TypeScript types matching backend schemas
src/pages/ScenarioLab.tsx                           — Scenario Lab page (for /scenarios route)
src/pages/Evaluation.tsx                            — Evaluation & AI Controls page (for /evaluation route)
src/components/scenario-lab/ScenarioList.tsx         — left panel: 30 scenarios grouped by category
src/components/scenario-lab/ScenarioDetail.tsx       — right panel: detail + run button + results
src/components/scenario-lab/RunAllProgress.tsx       — progress bar for batch execution
src/components/evaluation/PerformanceTab.tsx          — KPIs, charts, matrix, baseline table
src/components/evaluation/AccuracyChart.tsx           — ECharts grouped bar chart by category
src/components/evaluation/CalibrationCurve.tsx        — ECharts calibration curve
src/components/evaluation/ResultsMatrix.tsx           — scenario x outcome grid
src/components/evaluation/BaselineTable.tsx           — engine vs baselines comparison
src/components/evaluation/AIControlsTab.tsx           — 7 control cards + compliance ring
```

**Files to modify:**

- `src/App.tsx` — replace `<Placeholder />` for `/scenarios` with `<ScenarioLab />`, and ADD a new route: `<Route path="/evaluation" element={<Evaluation />} />`
- `src/lib/api.ts` — ADD your API functions at the end (do NOT modify existing code, just append):

```typescript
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

Don't forget to add the type imports at the top of `api.ts`.

### Step 4: Types to create in `src/types/scenario.ts`

```typescript
import type { AlarmSeverity } from "./alarm";
import type { Topology } from "./topology";
import type { Candidate } from "./incident";

export interface FaultSpec {
  device_id: string;
  fault_type: string;    // "down" | "degraded" | "silent"
  alarms: Array<{ alarm_type: string; severity: AlarmSeverity }>;
}

export interface Scenario {
  id: string;
  name: string;
  category: string;      // "single_fault" | "multi_fault" | "silent_failure"
                         // | "maintenance_decoy" | "backup_path"
                         // | "shared_risk" | "cascading" | "ambiguous"
  description: string;
  difficulty: string;    // "easy" | "medium" | "hard"
  topology_override?: Topology;
  faults: FaultSpec[];
  ground_truth: string[];  // device IDs of actual root causes
}

export interface ScenarioResult {
  scenario_id: string;
  top1_match: boolean;
  top3_match: boolean;
  mrr: number;
  confidence: number;
  time_ms: number;
  candidates: Candidate[];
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
  baselines: Record<string, Record<string, number>>;    // { random_guess: {...}, most_connected: {...} }
  calibration_buckets: CalibrationBucket[];
}

export interface AIControl {
  id: string;
  name: string;
  description: string;
  status: string;        // "pass" | "fail" | "warn"
  evidence: string;
  last_verified: string; // ISO 8601
}
```

### Step 5: API endpoints you'll use

```
GET  /api/scenarios                      → list[Scenario]       (30 scenarios)
GET  /api/scenarios/{id}                 → Scenario
POST /api/scenarios/{id}/run             → ScenarioResult
POST /api/scenarios/run-all              → list[ScenarioResult]  (runs all 30, returns full list)
GET  /api/evaluation/summary             → EvalSummary
GET  /api/evaluation/controls            → list[AIControl]       (7 controls)
```

**Important backend notes:**
- `POST /api/scenarios/run-all` is synchronous — it runs all 30 scenarios and returns the full results array in one response. There is no incremental progress endpoint. Show an indeterminate progress bar.
- `GET /api/evaluation/summary` returns aggregate metrics. The `baselines` dict has keys `random_guess` and `most_connected`, each with `top1_accuracy`, `top3_accuracy`, `mean_mrr`. Baselines don't have MTTR — show "—" in that column.
- `calibration_buckets` in EvalSummary are pre-computed by the backend — plot them directly (predicted on X, actual on Y).
- Scenario API endpoints are stateless — they generate topology and run RCA on each request. Results are not persisted.

### Step 6: Integration points

- **TopologyGraph**: Import from `../components/war-room/TopologyGraph.tsx`. Props: `topology`, `loading`, `selectedDevice`. Use this for scenario topology previews (pass the topology from the scenario response). For read-only preview, it still works — just don't pass `selectedDevice`.
- **Sidebar navigation**: The sidebar already has a link to `/scenarios` (FlaskConical icon). You need to make sure the `/evaluation` route works too — the sidebar doesn't have a dedicated icon for it yet. You can either:
  - Add an Evaluation nav item in `Layout.tsx` (but coordinate with Arnav), or
  - Add a tab/link from the Scenario Lab header to switch to Evaluation view, or
  - Use the existing Settings icon slot for Evaluation

### Step 7: Run and verify

```bash
# Backend must be running:
docker compose -f docker/docker-compose.yml up -d db api
curl -X POST http://localhost:8000/api/topology/generate

# Verify scenarios are loaded:
curl http://localhost:8000/api/scenarios | python -c "import json,sys; d=json.load(sys.stdin); print(f'{len(d)} scenarios')"
# Should print: 30 scenarios

# Frontend:
cd frontend
npm run dev

# Type check:
npx tsc --noEmit
```

Build must compile with zero TypeScript errors.

### Step 8: Evaluation screen is the demo showpiece

The Evaluation & AI Controls screen is what judges will look at to understand the system's quality. Make it visually impressive:
- KPI numbers should be large and confident (32px JetBrains Mono, tabular-nums)
- Charts should be clean and readable (use ECharts with the design system colors)
- The AI Controls checklist should feel like a compliance dashboard
- Overall compliance ring/donut should be prominent at the top
- Baseline comparison table should clearly show our engine outperforming baselines
