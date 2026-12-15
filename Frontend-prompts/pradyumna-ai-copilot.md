# Developer 3 — AI Copilot Panel

> **Read `00-design-system.md` first.** This prompt inherits the full
> design system (colors, typography, spacing, components, animations,
> layout shell). Do not deviate from it.

## Feature C — AI Copilot Panel

Build the **AI Copilot** panel. This is a slide-out panel accessible from the
Incident & Approval screen. It shows AI-generated explanations, severity
assessments, ticket drafts, and runbook suggestions for the current incident.

The key design challenge: AI content must be clearly distinguished from
deterministic engine output. Engineers must always know what came from the
graph algorithm (trustworthy, deterministic) versus what came from the LLM
(helpful but needs verification). The `--ai` violet color is the marker.

## Layout

```
┌──────────────────────────────────────────┐
│  Copilot Header (48px)                   │
├──────────────────────────────────────────┤
│                                          │
│  EXPLANATION SECTION                     │
│  (expandable, default open)              │
│                                          │
├──────────────────────────────────────────┤
│  SEVERITY ASSESSMENT                     │
│  (compact row)                           │
├──────────────────────────────────────────┤
│  TICKET DRAFT                            │
│  (expandable, default collapsed)         │
├──────────────────────────────────────────┤
│  RUNBOOK SUGGESTIONS                     │
│  (expandable, default collapsed)         │
├──────────────────────────────────────────┤
│  CHAT INPUT (fixed to bottom)            │
└──────────────────────────────────────────┘
```

Panel width: 440px. Slides in from the right edge with a 250ms ease-out
animation. `--bg-surface` background. Left border: 1px `--ai` (violet) —
this violet edge is the persistent visual cue that this panel is AI content.

## Copilot header

- Left: Sparkle/wand icon in `--ai` color + "AI Copilot" label (15px semibold, `--text-primary`)
- Right: close button (ghost × icon)
- Below: thin `--ai` horizontal line (1px)
- Subtle: "AI-generated content" label in 10px `--ai`, right-aligned

## Explanation section

The AI's natural language explanation of the root-cause analysis.

**Header row:** "Explanation" label + expand/collapse chevron +
model badge (use the `model` field from the API response — displays "mock"
in mock mode or the actual model ID like "claude-haiku-4-5" when using
Portkey; 10px pill, `--ai-muted` bg, `--ai` text) +
latency badge ("1.2s" computed from `latency_ms`, 10px pill, `--bg-elevated`).

**Content:** Rendered markdown with custom styling:
- Paragraphs: 14px, `--text-primary`, 1.6 line-height
- **Device names** in the text: rendered as inline chips/badges
  (`--bg-elevated` background, 12px mono, `--text-primary`, 2px radius,
  2px 8px padding). Clicking a device name highlights it on the topology graph.
- **Signal references** in the text: rendered as small colored dots next to
  the signal name (e.g., "●Coverage" where ● is `--chart-1`)
- Block quotes (evidence citations): left 2px `--ai` border, `--bg-overlay`
  background, 13px italic

**Sources accordion:** Below the explanation. Collapsed by default.
"Based on N data points" label. Expand to see a bulleted list of specific
alarms, topology facts, and signals that informed the explanation.
Each source: 12px, `--text-secondary`, with a type icon (alarm bell, graph node, signal bar).

## Severity assessment

A compact single row:
- Severity badge: large pill (P1/P2/P3/P4), semantic color, 14px bold
- AI reasoning: one-line summary (use the `reasoning` field from
  `POST /api/copilot/severity/{id}`), 13px, `--text-secondary`
- Override button: small ghost button "Override" that opens an inline
  dropdown to change severity **client-side only** (no backend endpoint to
  persist overrides — just updates the displayed severity in the UI).
  `--text-muted`, becomes `--text-primary` on hover.

## Ticket draft

A ServiceNow-formatted incident ticket, editable before sending.

**Header:** "ServiceNow Ticket Draft" + expand/collapse + status ("Draft" / "Sent")

**Fields (when expanded):**
Each field is a labeled input area:
- **Title:** single line, editable text input, pre-filled by AI
- **Description:** multi-line textarea, pre-filled, 4–6 lines visible
- **Impact:** dropdown (1-High / 2-Medium / 3-Low), pre-selected by AI
- **Urgency:** dropdown (1-High / 2-Medium / 3-Low)
- **Affected CIs:** comma-separated device list (chips, removable)
- **Recommended Actions:** bulleted list, editable

All fields have a subtle `--ai` left border (2px) indicating AI-generated.
If the engineer edits a field, the border changes to `--info` (now human-modified).

**Actions:** "Copy to Clipboard" (ghost button) + "Send to ServiceNow" (primary button, `--info`).
"Send" is mocked for the demo — shows a success toast.

## Runbook suggestions

**Header:** "Relevant Runbooks" + count badge + expand/collapse

**Cards (when expanded):** 1–3 runbook cards stacked:
- Relevance badge: percentage, colored (≥80% green, 60-79% amber, <60% gray)
- Title: 14px semibold, `--text-primary`
- Excerpt: 2–3 lines, 13px, `--text-secondary`. Truncated with "Show more".
- Source: 11px, `--text-muted` (e.g., "runbook-core-router-failover.md")

## Chat input

Fixed to the bottom of the panel. Always visible.

- Input: single-line text input (expands to multi-line on focus if content
  is long), placeholder: "Ask about this incident..."
- Send button: small `--info` circle with arrow-up icon
- Above input (when chat history exists): scrollable chat messages.
  - Engineer messages: right-aligned, `--bg-elevated` bubble, 13px
  - AI responses: left-aligned, no bubble, 13px, with `--ai` left border (2px)
  - **Loading state:** While waiting for `POST /api/copilot/chat/{id}`
    response, show a typing indicator (three pulsing dots) in the AI
    response area. The backend returns the complete response in one JSON
    payload (no streaming) — display the full text once received.
  - Show `model` and `latency_ms` from the response below each AI message
    in 10px `--text-muted`.

## AI content markers (shared components for all screens)

Build these as **reusable components** that all other developers can import.
Place them anywhere AI content appears across the app:

- **AI badge:** Small pill with sparkle icon + "AI" text, `--ai-muted` bg, `--ai` text. 10px.
  Place next to any AI-generated text, number, or suggestion.
- **AI border:** 2px left border in `--ai` on any container holding AI content.
- **Confidence indicator:** Small horizontal bar (60px wide, 4px tall) showing
  model confidence. `--success` fill ≥0.80, `--warning` 0.60–0.79, `--critical` <0.60.

These shared components are your responsibility to build and export for the team.
