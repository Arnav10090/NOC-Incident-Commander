# Developer 1 — War Room Dashboard

> **STATUS: COMPLETE** — All War Room components are implemented and
> building cleanly. See implementation notes at the bottom of this file.

> **Read `00-design-system.md` first.** This prompt inherits the full
> design system (colors, typography, spacing, components, animations,
> layout shell). Do not deviate from it.

## Feature A — War Room

Build the **War Room** screen for a Network Operations Center application.
This is the main dashboard that NOC engineers monitor 24/7 during alarm
storms. It must feel like a command center: information-dense, real-time,
and immediately scannable.

## Layout

```
┌─────────────────────────────────────────────────────────────┐
│  KPI STRIP (56px tall, full width)                          │
├────────────┬──────────────────────────────┬─────────────────┤
│            │                              │                 │
│  ALARM     │    TOPOLOGY GRAPH            │  ACTIVE         │
│  FEED      │    (React Flow)              │  INCIDENTS      │
│            │                              │                 │
│  320px     │    fills remaining           │  280px          │
│            │                              │                 │
│            │                              │                 │
├────────────┴──────────────────────────────┴─────────────────┤
│  TIMELINE (140px tall, full width, ECharts)                 │
└─────────────────────────────────────────────────────────────┘
```

## KPI strip

A single horizontal row of 5 metric cards, evenly spaced, separated by
thin vertical 1px `--border-subtle` dividers (not individual card borders).
Background: `--bg-surface`. Height: 56px.

Each KPI:
- **Label:** 11px uppercase, `--text-muted`, letter-spacing 0.08em
- **Value:** 32px JetBrains Mono, `--text-primary`, tabular-nums
- **Trend indicator:** Small inline arrow (▲ or ▼) with color (green for
  improving, red for worsening), plus percentage, 11px, next to value
- Animate value changes with a spring counter (numbers roll, don't jump)

The 5 KPIs:
1. **Active Storms** — count of ongoing alarm storms
2. **Total Alarms** — count of uncleared alarms right now
3. **Affected Devices** — count of devices with active alarms
4. **Alarm Rate** — alarms/minute in the last 5 minutes, with inline
   sparkline (48px wide, 20px tall, `--chart-1` stroke, no axes)
5. **Mean Duration** — average time since each storm started, formatted as `12m 34s`

## Alarm feed (left panel)

A vertically scrolling list of incoming alarms, newest at the top. New alarms
slide in from the left with a 200ms animation.

Each alarm row (68px tall, full panel width):
- Left: severity badge (pill, colored per severity)
  - Critical: `--critical` / `--critical-muted`
  - Major: `--warning` / `--warning-muted`
  - Minor: `--info` / `--info-muted`
  - Warning: `--text-muted` / `--bg-elevated`
- Middle:
  - Device name: 14px semibold, `--text-primary`. Truncate with ellipsis.
  - Alarm type: 12px, `--text-secondary`. Below device name.
- Right: timestamp, 11px JetBrains Mono, `--text-muted`. Relative ("2m ago").

Row separator: 1px `--border-muted`. Hover: `--bg-elevated` background,
cursor pointer. Click: highlight the corresponding device on the topology graph
(pan to it, pulse its ring).

**Panel header:** "LIVE ALARMS" label (11px uppercase `--text-muted`) with a
real-time count badge and a small pulsing green dot indicating live connection.
Below: filter row with severity toggle buttons (small ghost pills: Critical /
Major / Minor / All).

## Topology graph (center)

The main visual. An interactive network graph rendered with React Flow.

**Nodes (custom React Flow node component):**
- Shape: circle, 40px diameter
- Background: `--bg-elevated`
- Border: 2px solid, color based on device type:
  - Router: `--chart-1` (blue)
  - Switch: `--chart-2` (emerald)
  - Server: `--chart-5` (violet)
  - OLT: `--chart-6` (cyan)
  - Power/Shared resource: `--chart-3` (amber)
- Center: small icon (12px, Lucide icons) matching device type
- Label below node: device name, 10px, `--text-muted`

**Alarm state on nodes:**
- Healthy: default styling above
- Alarming: outer ring animation. The ring is a second circle, 52px,
  `--critical` stroke (or severity-appropriate color), animating:
  scale 1→1.2, opacity 0.6→0, repeat infinity, 2s duration. This creates
  a sonar-pulse effect radiating outward.
- Selected: 2px `--info` border, `--info-muted` fill

**Edges:**
- Physical link: solid 2px line, `--border-subtle` (healthy) or severity color (alarming)
- Logical link: dashed 2px line, same color rules
- Power/shared: dotted 1px line, `--chart-3`
- Animated data-flow: for active edges, tiny dots (3px circles, `--info`
  opacity 0.5) moving along the edge path at constant speed. Gives a sense
  of "alive network." Only on a few key backbone edges, not all.

**Controls (bottom-right of graph area):**
- Zoom in / out buttons (ghost style, 32px square, stacked vertically)
- Fit-to-view button (expand icon)
- Minimap toggle
- Background: very subtle dot grid pattern, `--border-muted` color, 24px spacing

## Active incidents (right panel)

A list of current alarm storm incidents, ordered by severity then time.

**Data source:** `GET /api/incidents/?status=investigating` returns
`list[Incident]`. Poll every 10 seconds (or refresh on WebSocket storm event).

Each incident card (panel width, ~100px tall):
- Top row: incident ID (`INC-001`, 13px mono, `--text-secondary`) + severity
  badge + time since start (mono, `--text-muted`)
- Middle: brief summary line, e.g., "12 alarms across 8 devices in Ring-A"
  (14px, `--text-primary`). Use `incident.alarm_count` and
  `incident.affected_device_count`.
- Bottom: status badge (Investigating / Analyzing / Awaiting Approval) +
  confidence score if available (e.g., "87%", mono, colored by confidence:
  ≥80% green, 60–79% amber, <60% red).
  **Note:** `incident.top_candidate` may be `null` if analysis is not yet
  complete — show a "—" placeholder instead of confidence in that case.
- Left border: 3px solid, colored by severity (critical=red, major=amber, etc.)
- Hover: `--bg-elevated`, slight left-border glow. Click: navigate to
  Incident & Approval screen for this incident.

**Panel header:** "ACTIVE INCIDENTS" (11px uppercase), count badge.
If no active incidents: centered empty state illustration (simple line art
of a calm radar screen) with "All quiet" text in `--text-muted`.

## Timeline (bottom)

An ECharts area chart showing alarm ingestion rate over the last 60 minutes.

- X-axis: time labels every 10 minutes, 11px `--text-muted`
- Y-axis: alarms/minute, 11px `--text-muted`, grid lines `--border-muted` at 0.3 opacity
- Area fill: gradient from `--chart-1` at 0.3 opacity (top) to transparent (bottom)
- Line: 2px `--chart-1`, smooth curve
- Current value marker: filled circle on the rightmost data point
- If alarm rate spikes above threshold: area above threshold colored `--critical` at 0.15 opacity
- Background: `--bg-surface`
- Chart should auto-scroll/update as new data arrives, smooth transition on new points

## States

- **Loading:** Skeleton placeholders (pulsing `--bg-elevated` blocks) matching
  layout positions. 300ms stagger between groups.
- **Empty (no alarms):** Topology graph still visible (the network exists, just
  healthy). Alarm feed shows "No active alarms" centered. KPIs show zeros.
  Timeline shows flat zero line.
- **Storm detected:** Flash the KPI strip border to `--critical` for 1 second
  (a subtle attention pulse), then settle. New incident card animates in.

---

## Implementation notes (for other developers)

> This section documents what was actually built. Other developers building
> their frontend features should reference these patterns.

### File inventory

| File | Purpose |
|------|---------|
| `src/pages/WarRoom.tsx` | Main page — fetches topology/alarms/metrics/incidents via `Promise.allSettled`, 10s polling, wires WebSocket hook, manages `selectedDevice`/`prevMetrics`/`stormFlash` state |
| `src/components/war-room/KpiStrip.tsx` | 5 KPIs with 32px JetBrains Mono values, tabular-nums, trend arrows (prev vs current), inline sparklines (48x20px), storm flash border animation |
| `src/components/war-room/AlarmFeed.tsx` | Scrolling alarm list with severity badges, 68px rows, `onSelectDevice` callback for topology interaction |
| `src/components/war-room/TopologyGraph.tsx` | React Flow graph with 40px DeviceNode circles, type-colored borders, sonar animation on alarming devices, selected device highlight + pan, fullscreen expand modal via `createPortal` with legend |
| `src/components/war-room/ActiveIncidents.tsx` | Incident cards with 3px left severity border (derived from alarm_count), severity + status badges, confidence %, click navigates to `/incidents/:id` |
| `src/components/war-room/Timeline.tsx` | ECharts area chart with split series: blue below spike threshold, red above. Current value scatter marker. Rate display top-right corner. |
| `src/hooks/useAlarmWebSocket.ts` | Connects to `/api/ws/alarms` + `/api/ws/metrics`, dispatches `onNewAlarm`/`onAlarmCleared`/`onStormDetected`/`onMetricsUpdate` callbacks, 5s auto-reconnect |
| `src/components/Layout.tsx` | 64px sidebar with NavLink icons (Activity, Shield, FlaskConical, Settings), active state has 2px blue left bar |
| `src/lib/api.ts` | Shared fetch wrapper using `/api` prefix (Vite-proxied). Exports: `topologyApi`, `alarmsApi`, `metricsApi`, `incidentsApi` |
| `src/lib/utils.ts` | `formatDuration`, `relativeTime`, `severityColor`, `severityBg` helpers |
| `src/types/topology.ts` | `Device`, `Link`, `Topology`, `DeviceType`, `DeviceStatus`, `LinkType` |
| `src/types/alarm.ts` | `Alarm`, `AlarmStorm`, `DashboardMetrics`, `WsAlarmMessage`, `WsMetricsMessage` |
| `src/types/incident.ts` | `Incident`, `Candidate`, `SignalScores`, `TimelineEvent`, `IncidentStatus` |
| `src/index.css` | Full design system: dark-only CSS tokens, font imports, `pulse` + `sonar` keyframe animations, custom scrollbar |

### Key patterns for other developers

1. **Data fetching**: `WarRoom.tsx` uses `Promise.allSettled` with 10s `setInterval` polling. Each API call succeeds or fails independently — the UI degrades gracefully.

2. **WebSocket**: `useAlarmWebSocket` hook connects to both WS endpoints. Callbacks are stored in a ref to avoid reconnect on every render. Import and use in your page if you need real-time updates.

3. **React Flow caveats**: CSS custom properties (`var(--...)`) don't work inside React Flow's SVG canvas. Use hardcoded hex colors from the design system when styling nodes/edges.

4. **Severity derivation**: `ActiveIncidents.tsx` derives severity from `alarm_count` (>=20: critical, >=10: major, else: minor) since the backend `Incident` schema has no `severity` field.

5. **Interactions**: `AlarmFeed` calls `onSelectDevice(alarm.device_id)` on row click. `WarRoom` passes this as `selectedDevice` to `TopologyGraph`, which highlights and pans to that node.

### Dependencies installed

```json
{
  "react": "^19.1.0",
  "react-dom": "^19.1.0",
  "react-router-dom": "^7.6.2",
  "@xyflow/react": "^12.8.2",
  "echarts": "^5.6.0",
  "echarts-for-react": "^3.0.2",
  "framer-motion": "^12.12.1",
  "lucide-react": "^0.513.0",
  "tailwindcss": "^4.1.10",
  "@tailwindcss/vite": "^4.1.10"
}
```
