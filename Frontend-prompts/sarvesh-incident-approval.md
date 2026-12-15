# Developer 2 — Incident & Approval

> **Read `00-design-system.md` first.** This prompt inherits the full
> design system (colors, typography, spacing, components, animations,
> layout shell). Do not deviate from it.

## Feature B — Incident & Approval

Build the **Incident & Approval** screen. This is where an NOC engineer
investigates a specific alarm storm, reviews the AI engine's root-cause
analysis, and decides whether to approve, reject, or escalate.

The screen must make the engineer feel confident in the analysis. Show your
work: every signal, every score, every piece of evidence. Trust is built
through transparency, not simplicity.

## Layout

```
┌─────────────────────────────────────────────────────────────┐
│  INCIDENT HEADER (72px, full width)                         │
├────────────┬──────────────────────────────┬─────────────────┤
│            │                              │                 │
│  CANDIDATE │   TOPOLOGY SUBGRAPH          │  SIGNAL         │
│  RANKING   │   (React Flow)              │  BREAKDOWN      │
│            │                              │                 │
│  300px     │   fills remaining            │  320px          │
│            │                              │                 │
├────────────┴──────────────────────────────┴─────────────────┤
│  INCIDENT TIMELINE (100px) + ACTION BAR (64px)              │
└─────────────────────────────────────────────────────────────┘
```

## Incident header

Full-width bar, `--bg-surface`, 1px bottom border.

Left side:
- Back arrow (ghost icon button, returns to War Room)
- Incident ID: `INC-001`, 24px mono, `--text-primary`
- Severity badge: large pill (P1/P2/P3/P4), semantic color
- Status badge: pill with status text and icon
  - Investigating: `--info` spinner icon
  - Awaiting Approval: `--warning` clock icon
  - Approved: `--success` check icon
  - Escalated: `--warning` alert icon
  - Rejected: `--critical` x icon

Right side:
- Storm started: absolute time + duration ("14:23:07 UTC · 8m 42s ago"), 13px mono, `--text-muted`
- Alarm count: "23 alarms", 13px, `--text-secondary`
- Affected devices: "12 devices", 13px, `--text-secondary`

## Candidate ranking (left panel)

An ordered list of suspected root causes, ranked by score. This is the core
output of the analysis engine.

Each candidate card:
- **Rank indicator:** large number (24px mono, `--text-muted`) on the left edge
- **Device name:** 15px semibold, `--text-primary`
- **Device type:** 11px uppercase tag, `--text-muted`
- **Score:** large number, 24px mono. Color: ≥0.80 `--success`, 0.60–0.79
  `--warning`, <0.60 `--text-muted`
- **Confidence:** small badge below score. Same color scale.
- **Top candidate (#1):** Has a left border accent (3px `--info`) and slightly
  lighter background (`--bg-elevated`). The word "Top Candidate" in 11px
  uppercase `--info` above the device name.

**Selection:** Click a candidate to select it. Selected candidate: `--border-active`
border, `--info-muted` background tint. The topology subgraph and signal
breakdown update to reflect the selected candidate.

**If confidence < 0.70:** A subtle warning strip at the top of the panel:
"Low confidence — escalation recommended" in `--warning` text on `--warning-muted`
background. 12px, with an alert-triangle icon.

## Topology subgraph (center)

A focused React Flow graph showing only the relevant portion of the network
around the incident. This is NOT the full topology — it's the subgraph
containing all alarming devices, the selected candidate, and their connecting
paths (2–3 hops).

**Node styling (same base as War Room, with additions):**
- **Selected root-cause candidate:** Larger node (56px), thick `--info` border
  (3px), pulsing glow effect (`box-shadow: 0 0 20px rgba(59,130,246,0.4)`
  animating opacity). Distinct from alarm-state pulse.
- **Alarming devices:** Severity-colored ring (same as War Room).
- **Healthy but affected (in path):** Default styling, no ring.
- **Silent device (stopped reporting):** Dashed border, `--warning` color,
  ghost/question-mark icon overlay. This calls attention to "this device
  should be talking but isn't."
- **Device in maintenance:** Striped/hatched border pattern, `--text-muted`
  color. Visually de-emphasized.

**Edge styling:**
- **Broken path (simulated failure):** Red dashed line (`--critical`, 2px dashed)
  with an × icon at the break point.
- **Working path:** Solid `--border-subtle`.
- **Path from candidate to affected device:** When hovering a candidate, animate
  a trace from the candidate node outward to each affected device — a traveling
  highlight along the edges (200ms per hop).

## Signal breakdown (right panel)

Shows the 6 weighted signals for the currently selected candidate. This is
the evidence panel — it must be crystal clear.

**Overall score (top of panel):**
- Large score: 48px mono, centered, semantic color
- Label: "COMPOSITE SCORE" in 11px uppercase `--text-muted`
- Confidence bar: horizontal bar beneath, filled to confidence %, color coded

**Signal bars (main content):**
Six horizontal bars, stacked vertically, each showing one signal.

Per signal:
- Left: Signal name and weight, 13px
  - "Coverage" / `×0.30`
  - "Precision" / `×0.15`
  - "Time-first" / `×0.15`
  - "Silence" / `×0.10`
  - "Direct Evidence" / `×0.20`
  - "Change Corr." / `×0.10`
- Center: horizontal bar, max width = panel width - labels.
  - Track: `--bg-elevated`, 8px tall, 4px radius
  - Fill: `--chart-1` (blue), width proportional to signal value (0–1).
  - Weighted contribution shown as a darker overlay segment showing
    how much this signal contributes to the total score.
- Right: raw value, 13px mono (e.g., "0.92")

Bars should animate in from zero width when a candidate is selected,
150ms stagger per bar.

**Signal interpretation hints (below bars):**
Below each non-zero signal bar, show a short static hint in 12px
`--text-secondary` explaining what the signal measures:
- Coverage: "Fraction of alarming devices reachable from this device"
- Precision: "Low false-positive rate in reachable area"
- Time-first: "How early this device alarmed relative to others"
- Silence: "Device expected to alarm but stayed silent"
- Direct Evidence: "Device's own alarm indicates a fault"
- Change Corr.: "Recent configuration or firmware change detected"

These are static descriptions, not computed from data. Only show hints
for signals with values > 0.

## Incident timeline (bottom-left)

A horizontal timeline showing key events in this incident's lifecycle.
**Data source:** `GET /api/incidents/{id}/timeline` returns
`list[TimelineEvent]`. Event types are system-level only (not individual
alarms): `storm_detected`, `analysis_started`, `analysis_complete`,
`escalated`, `approved`, `rejected`.

- Thin horizontal track line: 2px, `--border-subtle`
- Event dots on the track: 10px circles, colored by event_type:
  - System events (`storm_detected`, `analysis_started`, `analysis_complete`): `--info`
  - Human approve: `--success`
  - Human reject: `--critical`
  - Escalation: `--warning`
- Hover on a dot: tooltip with `event.description` and `event.timestamp`
- Current time: pulsing dot at the right end of the track
- Time labels: 11px mono, `--text-muted`, at start, key events, and now

## Action bar (bottom-right)

Three primary action buttons, right-aligned, 48px tall:

1. **Approve** — `--success` background, white text, check icon.
   "Approve Root Cause"
2. **Escalate** — `--warning` background, dark text, alert-triangle icon.
   "Escalate to Senior"
3. **Reject** — ghost style with `--critical` text and border, x icon.
   "Reject Analysis"

Each button: on click, show a confirmation tooltip/popover above the button
("Approve INC-001 with Router-A7 as root cause?" + Confirm/Cancel).
After confirmation: button briefly shows a success state (checkmark animation),
then the incident header updates.

## States

- **Loading (analysis in progress):** Candidate panel shows a progress
  animation — a subtle scanning/analyzing visual (horizontal line sweeping
  across the topology graph, à la a radar sweep). Candidate slots show
  skeleton placeholders. Status: "Analyzing..."
- **Analysis complete, awaiting approval:** Default layout as described.
- **Approved:** Green success banner slides down from header. Action buttons
  disabled. Status badge updates.
- **Escalated:** Amber banner with "Escalated to senior engineer" message.
