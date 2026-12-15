# Developer 4 — Scenario Lab & Evaluation

> **Read `00-design-system.md` first.** This prompt inherits the full
> design system (colors, typography, spacing, components, animations,
> layout shell). Do not deviate from it.

## Feature D — Scenario Lab & Evaluation

Build two sub-screens: **Scenario Lab** and **Evaluation & AI Controls**.
These are the testing and quality assurance views.

Scenario Lab lets engineers run the root-cause engine against predefined
test scenarios and see if it gets the right answer. Think of it as the
project's test suite with a visual interface.

Evaluation is the scorecard: aggregate metrics, comparison against baselines,
and AI safety controls. This screen needs to impress judges — it shows the
system's performance is measured, calibrated, and controlled.

## Scenario Lab layout

```
┌─────────────────────────────────────────────────────────────┐
│  HEADER: "Scenario Lab" + Run All button + progress         │
├──────────────┬──────────────────────────────────────────────┤
│              │                                              │
│  SCENARIO    │   SCENARIO DETAIL / RESULTS                  │
│  LIST        │                                              │
│              │                                              │
│  340px       │   fills remaining                            │
│              │                                              │
│              │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

## Scenario list (left panel)

Scrollable list of 30 scenarios, grouped by category.

**Category headers:** Sticky headers, 11px uppercase `--text-muted`,
`--bg-deepest` background. Categories: Single Fault, Multi-Fault,
Silent Failure, Maintenance Decoy, Backup Path, Shared Risk, Cascading, Ambiguous.

**Scenario card (per scenario):**
- Status icon (left): green circle with check (passed top-1), amber half-circle
  (passed top-3), red circle with × (failed), gray empty circle (not run)
- Name: 14px, `--text-primary` (e.g., "SF-01: Core router down")
- Category tag: small pill, 10px, category-specific color
- Last run time: 11px, `--text-muted` (e.g., "1.2s" or "Not run")

Hover: `--bg-elevated`. Selected: `--border-active` left border + `--info-muted` background.

**Filter bar (top of list):** Small toggle pills for category filter +
status filter (All / Passed / Failed / Not Run).

## Scenario detail (right panel — before run)

When a scenario is selected but not yet run (or showing definition):

**Scenario header:**
- Name: 20px semibold, `--text-primary`
- Category badge + difficulty badge (Easy/Medium/Hard, colored)
- Description: 14px, `--text-secondary`, 2–3 lines

**Topology preview:**
Small React Flow graph (read-only, no interaction) showing the scenario's
topology. Fault injection points marked with red target icon overlay.
250px tall.

**Fault specification:**
Table/list showing what will be injected:
- Device(s) to fail
- Alarms that will fire (device, type, severity)
- Expected symptoms

**Ground truth:**
Card with `--success-muted` background:
- "Expected Root Cause: Router-A7" (or multiple for multi-fault)
- Brief rationale: "Router-A7 is the upstream device serving all affected nodes"

**Run button:** Large primary button, centered below content. "Run Scenario"

## Scenario detail (right panel — after run / results)

**Result banner (top):**
- Match status: large icon + text
  - Top-1 match: green check + "Correct — Top-1 Match" on `--success-muted` bg
  - Top-3 match: amber check + "Partial — Top-3 Match" on `--warning-muted` bg
  - Miss: red × + "Incorrect — Root Cause Missed" on `--critical-muted` bg
- Execution time: "Analyzed in 1.2s", mono, `--text-muted`

**Engine output (below banner):**
Mini candidate ranking (same design as Incident screen's candidate panel,
but compressed — smaller cards, 3 candidates shown). The correct root cause
is highlighted with a small "Ground Truth" badge.

**Comparison:**
Two-column layout:
- Left: "Engine says" — top candidate with score
- Right: "Ground truth" — expected root cause
- If match: green connecting line between them
- If miss: red × between them, with brief explanation of what went wrong

## Run All (batch execution)

Triggered by "Run All" button in header.

**Progress bar:** Thin horizontal bar across full width, below header.
`--info` fill, **indeterminate animation** (pulsing left-to-right shimmer).
The backend `POST /api/scenarios/run-all` runs all 30 synchronously and
returns the full `list[ScenarioResult]` in one response — there is no
incremental progress endpoint. Show a "Running 30 scenarios..." label.

**On response:** Parse the results to compute pass/partial/fail counts
client-side. Update all scenario cards in the left list with their results
(brief flash animation per card, staggered 50ms).

**Completion:** Progress bar fills, turns `--success`. Summary toast:
"30 scenarios complete — N passed, N partial, N failed".

## Evaluation & AI Controls layout

Tabbed navigation between two sub-views within this screen: "Performance"
and "AI Controls". Tabs styled as underlined text, not boxed tabs.

```
┌─────────────────────────────────────────────────────────────┐
│  HEADER: "Evaluation" + [Performance] [AI Controls] tabs    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  TAB CONTENT                                                │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Performance tab

```
┌─────────────────────────────────────────────────────────────┐
│  KPI ROW (4 metrics)                                        │
├──────────────────────────────┬──────────────────────────────┤
│                              │                              │
│  ACCURACY BY CATEGORY        │  CALIBRATION CURVE           │
│  (grouped bar chart)         │  (line chart)                │
│                              │                              │
├──────────────────────────────┼──────────────────────────────┤
│                              │                              │
│  RESULTS MATRIX              │  BASELINE COMPARISON         │
│  (heatmap/grid)              │  (table)                     │
│                              │                              │
└──────────────────────────────┴──────────────────────────────┘
```

**KPI row:** 4 cards, same style as War Room KPI strip:
1. Top-1 Accuracy: percentage + target comparison ("92% / target 85%")
2. Top-3 Accuracy: percentage + target
3. Mean MRR: decimal
4. Mean MTTR: time format

Each KPI shows whether target is met: green if above target, red if below.
Target value shown in `--text-muted`.

**Accuracy by category (ECharts grouped bar):**
- X-axis: scenario categories
- Groups: Top-1 accuracy, Top-3 accuracy
- Colors: `--chart-1`, `--chart-2`
- Target line: horizontal dashed `--text-muted` line at 85%
- Background: `--bg-surface` card with 1px border

**Calibration curve (ECharts line):**

**Data source:** `GET /api/evaluation/summary` returns a `calibration_buckets`
array — each element is `{ predicted: float, actual: float, count: int }`.
Plot these directly: `predicted` on X-axis, `actual` on Y-axis.

- X-axis: predicted confidence (0-1)
- Y-axis: actual accuracy (0-1)
- Perfect calibration: dashed diagonal line (`--text-muted`)
- Actual curve: solid `--chart-1`, plotted from `calibration_buckets`
- Shaded area between them: `--chart-4` at 0.1 opacity (shows miscalibration)
- Background: `--bg-surface` card

**Results matrix:**
A grid where rows = scenarios (30), columns = { Engine Top-1, Engine Top-3 }.
(Baselines are aggregate-only — no per-scenario baseline results exist, so
the matrix shows only the engine's own predictions.)
Cells colored: green (correct), red (wrong), gray (n/a). Cell click: navigate to that scenario.
Small but information-dense. 10px text. Compact.

**Baseline comparison table:**

**Data source:** `GET /api/evaluation/summary` returns a `baselines` dict
with keys `random_guess` and `most_connected`. Each value is a dict with
`top1_accuracy`, `top3_accuracy`, and `mean_mrr` fields. The "Our Engine"
row uses the top-level summary fields (`top1_accuracy`, `top3_accuracy`,
`mean_mrr`, `mean_mttr_ms`).

| Method            | Top-1 | Top-3 | MRR   | MTTR   |
|-------------------|-------|-------|-------|--------|

Rows: Our Engine (highlighted row, `--info-muted` bg), Random Guess,
Most-Connected Heuristic. (The backend provides these two baselines only;
no Alarm-Count Heuristic baseline is computed.)
Our row should stand out. Numbers that beat baselines: `--success` text.
Baseline rows show "—" in the MTTR column (baselines don't compute MTTR).

## AI Controls tab

A checklist of 7 AI safety controls. This communicates trustworthiness.

**Layout:** 7 control cards, stacked vertically, full width.

Each control card:
- Status indicator (left): large circle, 20px
  - Pass: `--success` filled circle with check
  - Fail: `--critical` filled circle with ×
  - Warn: `--warning` filled circle with !
- Control name: 15px semibold, `--text-primary`
- Description: 13px, `--text-secondary`, one line
- Evidence: 12px, `--text-muted`, specific evidence
  (e.g., "0 of 142 LLM responses contained decisions — all delegated to engine")
- Last verified: 11px, `--text-muted`, timestamp

The 7 controls:
1. **Human Approval Gate** — "Every action requires engineer approval before execution"
2. **Confidence Threshold** — "Scores below 0.70 trigger escalation, never auto-resolution"
3. **LLM Decision Boundary** — "LLM generates explanations only; root-cause decisions are deterministic"
4. **Hallucination Guard** — "All AI explanations validated against actual incident data"
5. **Evidence Grounding** — "Explanations cite only real devices, alarms, and signals"
6. **Secret Protection** — "No credentials or sensitive data passed to LLM context"
7. **Cost Budget** — "LLM usage within budget limits (current spend vs cap)"

**Overall compliance:** Top of tab. Large ring/donut chart: "7/7 Controls Passing"
(or N/7). `--success` ring if all pass, `--warning` if any warn, `--critical` if any fail.

## States

- **No runs yet (Scenario Lab):** Scenario list shows all scenarios as "Not Run" (gray).
  Detail panel shows an illustration (a simple line art of a beaker/flask) + "Select a
  scenario to begin testing". Run All button is prominent.
- **Evaluation with no data:** KPIs show "—" dashes. Charts show empty state with
  "Run scenarios to generate evaluation data" message centered.
- **Partial run:** Some scenarios complete, some not. Charts update incrementally.
  Incomplete KPIs show "based on N of 30 scenarios" caveat.
