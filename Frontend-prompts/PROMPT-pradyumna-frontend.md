# Pradyumna — Frontend Session Prompt

Paste this into a fresh Claude Code session to build Feature C frontend.

---

## Instructions

You are building the **AI Copilot Panel** frontend for the NOC Incident Commander project. The backend is fully built and tested. The frontend project is scaffolded with the War Room (Feature A) already complete. Sarvesh may or may not have finished Feature B's IncidentDetail page yet — build your panel as an independent component.

### Step 1: Read the project context

Read these files in order before writing any code:

1. `CONTEXT.md` — shared contracts, schemas, and build status (pay attention to Feature A's "Frontend deviations" and "Notes for all frontend developers" sections)
2. `Frontend-prompts/00-design-system.md` — colors, typography, spacing, component patterns
3. `Frontend-prompts/pradyumna-ai-copilot.md` — your panel design spec

### Step 2: Understand what already exists

The frontend project is at `frontend/`. It's React 18 + TypeScript + Vite with Tailwind CSS v4.

**Already built by Arnav (DO NOT modify these files):**

- `src/App.tsx` — BrowserRouter with routes. You don't need to add routes — CopilotPanel is not a page, it's rendered inside IncidentDetail.
- `src/components/Layout.tsx` — 64px sidebar nav.
- `src/lib/api.ts` — API client. You need to ADD your `copilotApi` functions here (see below).
- `src/types/incident.ts` — `Incident`, `Candidate`, `SignalScores` types (you'll reference these).
- `src/lib/utils.ts` — shared helpers.
- `src/index.css` — design system CSS tokens including `--ai: #A78BFA` and `--ai-muted: #2E1065` (the AI marker colors are already defined).

**Key technical details:**
- Tailwind CSS v4 (uses `@tailwindcss/vite` plugin, NO `tailwind.config.ts`)
- API calls use relative `/api` prefix — Vite proxies to backend at localhost:8000
- Design is dark-only (no light theme)
- All files must start with 2-line `// ABOUTME:` comments
- Framer Motion, Lucide React are installed
- When `PORTKEY_API_KEY` is empty (default), all LLM endpoints return deterministic mock responses with `model: "mock"` — this is fine for frontend development

### Step 3: What you need to build

**Files to create:**

```
src/types/copilot.ts                           — TypeScript types matching backend schemas
src/components/copilot/CopilotPanel.tsx         — main slide-out panel (440px, right side)
src/components/copilot/ExplanationSection.tsx    — rendered markdown explanation
src/components/copilot/SeverityAssessment.tsx    — P1-P4 badge + reasoning
src/components/copilot/TicketDraft.tsx           — editable ServiceNow ticket fields
src/components/copilot/RunbookSuggestions.tsx    — runbook match cards
src/components/copilot/CopilotChat.tsx           — bottom chat input + history
src/components/copilot/AiBadge.tsx               — shared: small "AI" pill marker
src/components/copilot/AiBorder.tsx              — shared: left violet border wrapper
src/components/copilot/ConfidenceBar.tsx         — shared: horizontal confidence bar
```

**Files to modify:**

- `src/lib/api.ts` — ADD your `copilotApi` object at the end (do NOT modify existing code, just append):

```typescript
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
      method: "POST",
      body: JSON.stringify({ message }),
    }),
};
```

Don't forget to add the type imports at the top of `api.ts`.

### Step 4: Types to create in `src/types/copilot.ts`

```typescript
export interface Explanation {
  incident_id: string;
  text: string;           // markdown
  sources: string[];
  model: string;
  latency_ms: number;
}

export interface SeverityAssessment {
  incident_id: string;
  severity: string;       // "P1" | "P2" | "P3" | "P4"
  reasoning: string;
  model: string;
}

export interface TicketDraft {
  title: string;
  description: string;
  impact: string;         // "1-High" | "2-Medium" | "3-Low"
  urgency: string;        // "1-High" | "2-Medium" | "3-Low"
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
  message: string;        // markdown
  model: string;
  latency_ms: number;
}
```

### Step 5: API endpoints you'll use

```
POST /api/copilot/explain/{incident_id}     → Explanation
POST /api/copilot/severity/{incident_id}    → SeverityAssessment
POST /api/copilot/ticket/{incident_id}      → TicketDraft
GET  /api/copilot/runbooks?device_type=router&fault_type=down  → list[RunbookMatch]
POST /api/copilot/chat/{incident_id}        → ChatResponse (body: { message: string })
```

All endpoints require a valid incident_id from Feature B's incidents table. To test, first create an incident:
```bash
# Generate topology + trigger a storm
curl -X POST http://localhost:8000/api/topology/generate
# Check for active storms
curl http://localhost:8000/api/alarms/storms
# Create an incident from a storm (use a real storm_id from above)
curl -X POST http://localhost:8000/api/incidents -H "Content-Type: application/json" -d '{"storm_id": "STORM_ID_HERE"}'
```

### Step 6: Integration with IncidentDetail

Your `CopilotPanel` component should accept these props:

```typescript
interface CopilotPanelProps {
  incidentId: string;
  isOpen: boolean;
  onClose: () => void;
}
```

Sarvesh's IncidentDetail page will render it like:
```tsx
{copilotOpen && (
  <CopilotPanel incidentId={id} isOpen={copilotOpen} onClose={() => setCopilotOpen(false)} />
)}
```

If Sarvesh hasn't built IncidentDetail yet, create a temporary test harness page to develop against. But do NOT add it to the routes — just use it locally.

### Step 7: Run and verify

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
