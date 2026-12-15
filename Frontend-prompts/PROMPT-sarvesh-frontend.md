# Sarvesh — Frontend Session Prompt

Paste this into a fresh Claude Code session to build Feature B frontend.

---

## Instructions

You are building the **Incident Investigation & Approval** frontend for the NOC Incident Commander project. The backend is fully built and tested. The frontend project is scaffolded with the War Room (Feature A) already complete.

### Step 1: Read the project context

Read these files in order before writing any code:

1. `CONTEXT.md` — shared contracts, schemas, and build status (pay attention to Feature A's "Frontend deviations" and "Notes for all frontend developers" sections)
2. `Frontend-prompts/00-design-system.md` — colors, typography, spacing, component patterns
3. `Frontend-prompts/sarvesh-incident-approval.md` — your screen design spec

### Step 2: Understand what already exists

The frontend project is at `frontend/`. It's React 18 + TypeScript + Vite with Tailwind CSS v4.

**Already built by Arnav (DO NOT modify these files):**

- `src/App.tsx` — BrowserRouter with routes. Your routes `/incidents` and `/incidents/:id` have `<Placeholder />` elements — replace them with your page components.
- `src/components/Layout.tsx` — 64px sidebar nav with Outlet. Your pages render inside this automatically.
- `src/lib/api.ts` — API client with `topologyApi`, `alarmsApi`, `metricsApi`, `incidentsApi` already defined. The `incidentsApi` object has: `create`, `list`, `get`, `approve`, `reject`, `escalate`, `getTimeline`.
- `src/types/incident.ts` — `Incident`, `Candidate`, `SignalScores`, `TimelineEvent`, `IncidentStatus` types already defined.
- `src/types/topology.ts` — `Device`, `Link`, `Topology` types.
- `src/types/alarm.ts` — `Alarm`, `AlarmStorm`, `DashboardMetrics` types.
- `src/lib/utils.ts` — `formatDuration`, `relativeTime`, `severityColor`, `severityBg` helpers.
- `src/index.css` — full design system CSS tokens on `:root`. Use these `var(--...)` values in your styles.
- `src/hooks/useAlarmWebSocket.ts` — WebSocket hook (you can use this if needed).
- `src/components/war-room/TopologyGraph.tsx` — Reusable topology graph component.

**Key technical details:**
- Tailwind CSS v4 (uses `@tailwindcss/vite` plugin, NO `tailwind.config.ts`)
- API calls use relative `/api` prefix — Vite proxies to backend at localhost:8000
- Design is dark-only (no light theme)
- All files must start with 2-line `// ABOUTME:` comments
- React Flow nodes use hardcoded hex colors (CSS vars don't work in SVG canvas)
- Framer Motion, Lucide React, ECharts (echarts-for-react) are all installed

### Step 3: What you need to build

**Files to create:**

```
src/pages/IncidentList.tsx          — list of all incidents (for /incidents route)
src/pages/IncidentDetail.tsx        — full incident investigation screen (for /incidents/:id route)
src/components/incident/CandidatePanel.tsx    — left panel: ranked candidates
src/components/incident/SignalBreakdown.tsx   — right panel: 6-signal bars
src/components/incident/IncidentTimeline.tsx  — bottom: horizontal event timeline
src/components/incident/ActionBar.tsx         — approve/reject/escalate buttons
```

**Files to modify:**
- `src/App.tsx` — replace the two `<Placeholder />` elements for `/incidents` and `/incidents/:id` with your components

**DO NOT create:**
- `src/types/incident.ts` (already exists)
- Any new API functions in `api.ts` (incidentsApi already has everything you need)
- Any new types — use what's in `src/types/`

### Step 4: API endpoints you'll use

```
GET  /api/incidents?status=investigating    → list[Incident]
GET  /api/incidents/{id}                    → Incident (with candidates, scores)
POST /api/incidents/{id}/approve            → Incident
POST /api/incidents/{id}/reject             → Incident
POST /api/incidents/{id}/escalate           → Incident
GET  /api/incidents/{id}/timeline           → list[TimelineEvent]
GET  /api/topology/subgraph?center={device_id}&hops=2  → Topology (for incident subgraph)
```

All are already wrapped in `src/lib/api.ts` as `incidentsApi.*` and `topologyApi.getSubgraph()`.

### Step 5: Integration points

- **TopologyGraph**: Import from `../components/war-room/TopologyGraph.tsx`. Props: `topology`, `loading`, `selectedDevice`. For the incident subgraph view, fetch the subgraph centered on the top candidate's device using `topologyApi.getSubgraph(deviceId, 2)`.
- **Copilot Panel placeholder**: Pradyumna will build a `<CopilotPanel>` component. Add a toggle button in the incident header ("AI Copilot") and conditionally render a placeholder div on the right side (440px wide). Pradyumna will replace it.
- **Navigation**: Clicking an incident in the War Room's ActiveIncidents panel already navigates to `/incidents/:id`.

### Step 6: Run and verify

```bash
# Backend must be running:
docker compose -f docker/docker-compose.yml up -d db api
curl -X POST http://localhost:8000/api/topology/generate

# Frontend:
cd frontend
npm run dev

# Type check:
npx tsc --noEmit
```

Build must compile with zero TypeScript errors.
