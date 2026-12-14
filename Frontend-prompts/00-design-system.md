# NOC Incident Commander — Shared Design System

> Every developer MUST read this file first. All feature prompts inherit
> this system. Apply it consistently across all screens so the app feels
> like one cohesive product.

## Design philosophy

This is a **mission-critical operations tool**. The design should feel like
a next-generation Network Operations Center: focused, authoritative, and
calm under pressure. Not a marketing dashboard. Not a generic admin panel.

**Three principles:**

1. **Calm urgency** — The interface communicates severity without creating
   panic. Critical information is prominent but not screaming. The engineer
   should feel in control, not overwhelmed.

2. **Information-dense but scannable** — Every pixel earns its place.
   Dense data, but clear visual hierarchy so the eye finds what matters
   in under 2 seconds.

3. **Alive** — Subtle motion and real-time updates show the system is
   actively working. Static screens feel broken in an operations context.

## Visual identity

**NOT** the typical SaaS dark theme with rounded cards. This should feel
purpose-built, like a Bloomberg Terminal crossed with SpaceX mission control.
Characteristics:
- Sharp, precise geometry. Minimal border-radius (4px max on cards, 6px on modals).
- Thin 1px borders, not heavy dividers.
- Strong typographic contrast — massive numbers for KPIs, fine text for labels.
- Restrained use of color — most of the screen is neutral. Color means something.
- Generous negative space between logical groups, tight spacing within groups.

## Color tokens

Apply these as CSS custom properties on `:root`.

```
Background:
  --bg-deepest:    #07090F     ← page background
  --bg-surface:    #0D1117     ← card/panel background
  --bg-elevated:   #161B22     ← hover, selected, nested panels
  --bg-overlay:    #1C2333     ← dropdowns, tooltips, modals

Border:
  --border-subtle:   #1E293B   ← structural dividers
  --border-active:   #3B82F6   ← focused input, selected card
  --border-muted:    #0F172A   ← barely-there separators

Text:
  --text-primary:    #E2E8F0   ← body text, headings (not pure white)
  --text-secondary:  #94A3B8   ← labels, help text
  --text-muted:      #64748B   ← timestamps, metadata
  --text-inverse:    #0D1117   ← text on colored backgrounds

Semantic (used ONLY to convey meaning, not decoration):
  --critical:        #EF4444   ← P1, critical alarms, errors, reject
  --critical-muted:  #7F1D1D   ← critical background tint
  --warning:         #F59E0B   ← P2, warnings, escalate
  --warning-muted:   #78350F   ← warning background tint
  --info:            #3B82F6   ← P3, informational, links, primary actions
  --info-muted:      #1E3A5F   ← info background tint
  --success:         #10B981   ← resolved, healthy, approved
  --success-muted:   #064E3B   ← success background tint
  --ai:             #A78BFA   ← AI-generated content marker (soft violet)
  --ai-muted:       #2E1065   ← AI content background tint

Chart palette (ordered, distinguishable, accessible):
  --chart-1:  #3B82F6   blue
  --chart-2:  #10B981   emerald
  --chart-3:  #F59E0B   amber
  --chart-4:  #EF4444   red
  --chart-5:  #A78BFA   violet
  --chart-6:  #06B6D4   cyan
```

Dark mode is the only mode. No light theme toggle needed.

## Typography

```
Font stack:   'Inter', system-ui, sans-serif
Monospace:    'JetBrains Mono', 'Fira Code', monospace

Scale:
  --text-xs:    11px / 1.4   ← timestamps, micro-labels
  --text-sm:    13px / 1.5   ← secondary info, table cells
  --text-base:  15px / 1.6   ← body text, descriptions
  --text-lg:    18px / 1.4   ← section titles
  --text-xl:    24px / 1.2   ← page titles, card headers
  --text-2xl:   32px / 1.1   ← KPI numbers
  --text-3xl:   48px / 1.0   ← hero metrics (dashboard only)

KPI numbers: JetBrains Mono, font-variant-numeric: tabular-nums
Labels above KPIs: Inter, 11px, uppercase, letter-spacing: 0.08em, --text-muted
```

## Spacing

8px base grid. Use multiples: 4, 8, 12, 16, 24, 32, 48, 64.
- Between logical sections: 32–48px
- Between cards in a group: 12–16px
- Card internal padding: 20–24px
- Inline element gap: 8–12px

## Components

**Cards:** `--bg-surface` background, 1px `--border-subtle` border, 4px
border-radius. No box shadow by default. On hover (interactive cards only):
border shifts to `--border-active`, background lightens by 2% (`--bg-elevated`).
Transition: 150ms ease-out.

**Badges / Tags:** Pill shape (full border-radius), 11px uppercase text,
semantic background tint + semantic text color. Example: critical alarm badge
is `--critical-muted` background, `--critical` text. Padding: 2px 10px.

**Buttons:**
- Primary: `--info` background, `--text-inverse` text, 4px radius. Hover: lighten 10%.
- Danger: `--critical` background, white text. Used ONLY for reject/delete.
- Success: `--success` background, white text. Used for approve/confirm.
- Ghost: transparent background, `--text-secondary` text, 1px `--border-subtle` border. Hover: `--bg-elevated` background.
- All buttons: 36px height, 13px semibold text, 150ms transition.

**Inputs / Selects:** `--bg-elevated` background, 1px `--border-subtle` border,
4px radius. Focus: `--border-active` border with `0 0 0 3px rgba(59,130,246,0.15)`
ring. 36px height, 15px text.

**Tables:** No outer border. Thin `--border-muted` row separators. Header row:
`--text-muted` 11px uppercase. Rows: `--text-primary` 13px. Hover: `--bg-elevated`
row background. No zebra striping.

## Animations (Framer Motion)

```
Page enter:     opacity 0→1, y: 12→0, duration: 300ms, ease: [0.25, 0.1, 0.25, 1]
Card stagger:   same as page enter, staggerChildren: 50ms
Hover lift:     scale: 1.01, transition: 150ms (cards only, NOT buttons)
Number change:  spring animation on KPI value change, stiffness: 100, damping: 15
List item add:  opacity 0→1, x: -8→0, duration: 200ms (alarm feed items)
Panel slide:    x: width→0, duration: 250ms, ease: [0.32, 0.72, 0, 1] (Copilot panel)
Pulse:          scale: 1→1.15→1, opacity: 0.8→0.4→0.8, repeat: Infinity, duration: 2s
                (alarming node ring on topology graph)
```

## Layout shell (shared by all screens)

```
┌──────────────────────────────────────────────────────┐
│ ┌──────┐                                             │
│ │      │  MAIN CONTENT AREA                          │
│ │  NAV │  (feature-specific)                         │
│ │  BAR │                                             │
│ │      │                                             │
│ │ 64px │                                             │
│ │      │                                             │
│ └──────┘                                             │
└──────────────────────────────────────────────────────┘
```

**Left nav:** 64px wide, `--bg-surface`, full height. Contains:
- Top: App icon (small, geometric, no text — just a stylized radar/pulse mark)
- Navigation icons (vertically stacked, 48px hit target, centered):
  1. War Room (radar/pulse icon)
  2. Incidents (target/crosshair icon)
  3. Scenario Lab (flask/beaker icon)
  4. Evaluation (chart-bar icon)
- Bottom: Settings gear icon
- Active state: left 2px `--info` accent bar, icon color `--text-primary`
- Inactive: icon color `--text-muted`
- Hover: icon color `--text-secondary`, `--bg-elevated` background

**Top region (inside content area):** 56px tall, flex row:
- Left: Page title (`--text-xl`, semibold) + subtitle/breadcrumb (`--text-muted`, 13px)
- Right: Global indicators (connection status dot, last data timestamp) + user avatar circle

## Tech stack (all features)

React 18 + TypeScript, Tailwind CSS, React Flow (topology graphs),
Apache ECharts (charts), Framer Motion (animations), shadcn/ui (as unstyled
base only — restyle everything to match this design system), Lucide icons.
