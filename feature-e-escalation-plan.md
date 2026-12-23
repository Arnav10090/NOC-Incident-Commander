# Feature E — Escalation System (Voice Call + Email Notification)

## What this feature does

An automated escalation system that runs on a configurable time window. Every N minutes, it:
1. Collects new active incidents
2. Groups related incidents together (same root cause = same group)
3. Assigns each group to the best-matched senior engineer based on expertise
4. Sends ONE professional email per engineer with all their groups
5. Makes ONE AI voice call per engineer via ElevenLabs TTS + Twilio
6. Retries if they don't pick up (configurable interval + max retries)
7. Calls the engineer's emergency contact once as the last resort

After that, the system's job is done. What the engineer does — delegating to juniors, investigating, resolving — is not in scope.

## Where this fits

```
Existing flow:
  Alarms → AlarmProcessor → Storm → Incident → RCA Engine → Copilot
  → Engineer watches War Room → Reviews incident → Approve/Reject

New escalation layer (after incident creation):
  Incident created → [NEW] Window fires every N min
  → Group incidents → Assign to engineer → Email + Call
  → Retry → Emergency contact → Done
```

**Depends on:** Features A (topology), B (incidents + RCA), C (Copilot severity/ticket for email content)

---

## Shared enums

File: `backend/app/schemas/__init__.py` (add to existing enums)

The existing `DeviceType` enum does not include `FIREWALL`. Since the escalation examples and real NOC topologies use firewalls, add `FIREWALL = "firewall"` to the existing `DeviceType` enum in `schemas/__init__.py`.

```python
# Add to existing DeviceType enum in schemas/__init__.py:
class DeviceType(str, Enum):
    ...existing values...
    FIREWALL = "firewall"      # ← NEW

class ExpertiseCategory(str, Enum):
    ROUTING        = "routing"
    SWITCHING      = "switching"
    OPTICAL        = "optical"
    SERVERS        = "servers"
    FIREWALL       = "firewall"   # ← maps from DeviceType.FIREWALL
    POWER          = "power"
    INFRASTRUCTURE = "infrastructure"

class EscalationGroupStatus(str, Enum):
    PENDING   = "pending"
    NOTIFIED  = "notified"
    ESCALATED = "escalated"
    RESOLVED  = "resolved"

class EscalationCallStatus(str, Enum):
    INITIATED  = "initiated"
    RINGING    = "ringing"
    COMPLETED  = "completed"
    NO_ANSWER  = "no-answer"
    BUSY       = "busy"
    FAILED     = "failed"
```

The `DEVICE_TYPE_TO_EXPERTISE` mapping belongs in the **service layer** (`services/escalation_assigner.py`), not in schemas — it's business logic, not a data shape. The existing `schemas/__init__.py` only contains enums.

```python
# In services/escalation_assigner.py:
DEVICE_TYPE_TO_EXPERTISE = {
    DeviceType.ROUTER:     ExpertiseCategory.ROUTING,
    DeviceType.SWITCH:     ExpertiseCategory.SWITCHING,
    DeviceType.OLT:        ExpertiseCategory.OPTICAL,
    DeviceType.SERVER:     ExpertiseCategory.SERVERS,
    DeviceType.FIREWALL:   ExpertiseCategory.FIREWALL,
    DeviceType.POWER_FEED: ExpertiseCategory.POWER,
    DeviceType.DUCT:       ExpertiseCategory.INFRASTRUCTURE,
}
```

Why an enum instead of `list[str]`: expertise values are a fixed set derived from DeviceType. Free-form strings allow typos ("routng"), case mismatches ("Routing"), and garbage values ("pizza") — all of which silently break the intersection-based assignment algorithm without any error. The enum ensures Pydantic rejects invalid values at the API boundary with a 422 error before they reach the database.

> **All expertise values in examples use valid enum values.** `FIREWALL` was added to both `DeviceType` and `ExpertiseCategory` to support firewall devices in the topology and expertise matching.

---

## What is NOT in scope

- What the engineer does after picking up — not our problem
- How they delegate to their junior engineers — not our problem
- Whether they read the email — not our problem
- Whether the emergency contact acts — not our problem
- Whether the incident gets resolved — not our problem
- Sub-engineer management, skill routing within teams — not our problem

---

## Existing backend structure (reference)

### Project layout

```
backend/app/
├── main.py                     # FastAPI app, lifespan, CORS
├── config.py                   # Settings from env vars
├── database.py                 # Async SQLAlchemy engine + session
├── models/
│   ├── __init__.py             # DeclarativeBase
│   ├── alarm.py                # AlarmModel, AlarmStormModel
│   ├── incident.py             # IncidentModel, CandidateModel, TimelineEventModel
│   ├── topology.py             # DeviceModel, LinkModel
│   ├── copilot.py
│   └── scenario.py
├── schemas/
│   ├── __init__.py             # Enums: DeviceType, AlarmSeverity, IncidentStatus
│   ├── alarm.py                # Alarm, AlarmCreate, AlarmStorm, DashboardMetrics
│   ├── incident.py             # Incident, Candidate, SignalScores, TimelineEvent
│   ├── topology.py             # Device, Link, Topology
│   ├── copilot.py
│   └── scenario.py
├── services/
│   ├── alarm_processor.py      # Dedup, flap, storm detection, WebSocket broadcast
│   ├── rca_engine.py           # Root-cause analysis (uses NetworkX)
│   ├── topology_generator.py   # Generates NetworkX graph, converts to/from schemas
│   ├── rca_signals.py          # Signal functions (coverage, precision, etc.)
│   ├── confidence.py           # Confidence calibration
│   ├── llm_workflow.py         # LangGraph LLM workflow for Copilot
│   └── ...
└── api/
    ├── router.py               # Master router, all sub-routers mounted here
    ├── alarms.py
    ├── incidents.py             # CRUD + approve/reject/escalate + timeline
    ├── topology.py
    ├── metrics.py
    ├── copilot.py
    ├── ws.py                   # WebSocket endpoints
    └── ...
```

### Key existing data we can use

- **IncidentModel**: has `id`, `storm_id`, `status`, `alarm_count`, `affected_device_count`, `created_at`, `resolved_at`
- **CandidateModel**: has `incident_id`, `device_id`, `device_name`, `device_type`, `confidence`, `score`, `signals`
- **AlarmStormModel**: has `alarm_ids`, `device_ids`
- **DeviceModel**: has `id`, `name`, `type` (router/switch/olt/server/power_feed/duct)
- **Topology graph**: NetworkX graph built from DeviceModel + LinkModel, already used by RCA engine
- **IncidentStatus enum**: `investigating`, `awaiting_approval`, `approved`, `rejected`, `escalated`
- **DeviceType enum**: `router`, `switch`, `olt`, `server`, `power_feed`, `duct`

### Key existing patterns to follow

- Async everywhere (asyncpg, AsyncSession, async def)
- Pydantic schemas for all API request/response
- SQLAlchemy ORM models with mapped_column
- FastAPI dependency injection for DB sessions (`Depends(get_db)`)
- Timeline events logged for every state change
- NetworkX graph loaded from DB via `_load_topology_graph()`
- Settings from environment variables via pydantic-settings

### Codebase patterns the escalation feature must respect

**1. No FK constraints in existing models.** `IncidentModel.storm_id` is a plain `String` referencing `AlarmStormModel.id` by convention — no `ForeignKey()`. Same for `CandidateModel.incident_id`. The escalation models use the same convention (plain string references) for consistency. If we add real FK constraints later, it would be a codebase-wide migration.

**2. `_load_topology_graph()` is private in `api/incidents.py`.** The grouper needs the NetworkX graph, but this function is inaccessible from services. **Action required:** Extract it into `services/topology_generator.py` (where `schema_to_topology` already lives) as a public `load_topology_graph(db: AsyncSession) -> nx.Graph` function. Update `api/incidents.py` to call the extracted version.

**3. Scheduler functions don't have FastAPI DI.** `run_escalation_window()` is called by APScheduler, not by a request handler. `Depends(get_db)` doesn't work there. **Must** create DB sessions manually using `async_session()` context manager (same pattern as the WebSocket handler in `api/ws.py`):
```python
async def run_escalation_window():
    async with async_session() as db:
        # ... all DB work inside this block
```

**4. Postgres ARRAY mutation gotcha.** `EscalationGroupModel.incident_ids` is `ARRAY(Text)`. When the cooldown check appends an incident to an existing group, mutating the Python list in-place (`group.incident_ids.append(x)`) does NOT trigger SQLAlchemy's dirty flag — the change is silently lost on commit. **Must** use full replacement: `group.incident_ids = [*group.incident_ids, new_id]`.

**5. Missing index on `IncidentModel.created_at`.** The window queries `created_at > last_window` every N minutes. Without an index, this table-scans all incidents. **Action required:** Add `index=True` to the `created_at` column in an Alembic migration.

**6. Batch-load related data.** The grouper needs storm `device_ids` and RCA candidates for each incident. Don't loop per-incident (3 queries × N incidents). Instead, batch-load all storms and candidates upfront with two `IN` queries:
```python
storm_ids = [inc.storm_id for inc in incidents]
storms = await db.execute(select(AlarmStormModel).where(AlarmStormModel.id.in_(storm_ids)))
candidates = await db.execute(select(CandidateModel).where(CandidateModel.incident_id.in_(incident_ids)))
```

---

## New dependencies

### pip packages (add to pyproject.toml)

```toml
[project.optional-dependencies]
escalation = [
    "twilio>=9.0",
    "elevenlabs>=1.0",
    "apscheduler>=3.10",
]
```

### External accounts (all free tier)

| Service | Purpose | Free tier |
|---------|---------|-----------|
| Twilio | Outbound phone calls + pickup detection | ~$15 trial credit |
| ElevenLabs | Natural voice TTS for notification message | 10,000 credits/month |
| SendGrid | Email delivery | 100 emails/day |

### Already available (no install needed)

| Library | Used for |
|---------|----------|
| jinja2 | Email HTML templates (installed via FastAPI/Starlette) |
| httpx | HTTP client for SendGrid API |
| networkx | Topology graph queries for grouping |

---

## New database models

File: `backend/app/models/escalation.py`

### EngineerModel

```
Table: engineers
  id:                str (PK, uuid)
  name:              str (not null)
  phone:             str (not null, e.g. "+919876543210")
  email:             str (not null)
  expertise:         list[str] (ARRAY of text, stored as enum values e.g. ["routing", "switching"])
                     Validated at schema layer via ExpertiseCategory enum — rejects invalid values
  emergency_contact: str (not null, one phone number)
  is_active:         bool (default true)
  created_at:        datetime (timezone-aware)
```

### ShiftModel

Each row = one shift for one engineer. API validates no gaps in coverage.

**Overnight shift constraint:** Shifts must NOT cross midnight. A 10PM-6AM shift must be split into two rows: `{day=Monday, start=22:00, end=24:00}` and `{day=Tuesday, start=00:00, end=06:00}`. This keeps the shift query simple (`start_time <= now < end_time`) and avoids the bug where `22:00 <= 02:00` evaluates to false, making overnight engineers invisible.

```
Table: shifts
  id:           str (PK, uuid)
  engineer_id:  str (references engineers.id)
  day_of_week:  int (0=Monday, 6=Sunday)
  start_time:   time (e.g. 08:00, must be < end_time)
  end_time:     time (e.g. 16:00, must be > start_time)
```

The API validates `start_time < end_time` on create/update and returns 422 if violated.

### EscalationGroupModel

Each row = one group of related incidents from a window run.

```
Table: escalation_groups
  id:              str (PK, uuid)
  window_id:       str (identifies which window run created this)
  incident_ids:    list[str] (ARRAY)
  device_ids:      list[str] (ARRAY, all affected devices)
  root_cause_id:   str (nullable, top RCA candidate device_id)
  root_cause_type: str (nullable, device type of root cause)
  category:        str (e.g. "routing", "switching")
  severity:        str (highest among incidents)
  engineer_id:     str (nullable until assigned, references engineers.id)
  status:          str (uses EscalationGroupStatus enum values)
  created_at:      datetime
  updated_at:      datetime
```

### EscalationCallModel

Audit trail for every call attempt.

```
Table: escalation_calls
  id:              str (PK, uuid)
  group_id:        str (nullable, references escalation_groups.id)
  engineer_id:     str (references engineers.id)
  phone_number:    str
  call_type:       str ("primary" / "emergency")
  attempt_number:  int
  twilio_call_sid: str (nullable)
  status:          str (uses EscalationCallStatus enum values)
  initiated_at:    datetime
  completed_at:    datetime (nullable)
```

### EscalationConfigModel

Single-row table for escalation settings.

```
Table: escalation_config
  id:                  str (PK, default "default")
  window_interval_min: int (default 5)
  retry_interval_min:  int (default 3)
  max_retries:         int (default 5)
  is_enabled:          bool (default true)
  last_window_at:      datetime (nullable, tracks when the last window ran)
  updated_at:          datetime
```

`last_window_at` is critical — the window process queries incidents with `created_at > last_window_at`. Without persisting this, a server restart causes ALL old incidents to be reprocessed. Must be stored in DB, not in-memory.

---

## Grouping algorithm

File: `backend/app/services/escalation_grouper.py`

### How it works (plain English)

Take all new incidents from the window. For every pair, ask:
1. Do they share any affected device? → same group
2. Do they have the same RCA root-cause candidate? → same group
3. Are their RCA candidates direct neighbors in the topology graph? → same group

If none of the above → separate groups.

Use Union-Find (disjoint set) data structure for efficient merging.

### Before grouping: cooldown check

Check new incidents against active groups from the PREVIOUS window:
- If a new incident shares devices or RCA candidate with an existing group → add it to that group, send update email, no new call
- Remaining incidents go through the grouping algorithm

### Before grouping: filter resolved

Skip any incident with status "approved" or "rejected". Only process active incidents.

### For each group, determine:

- **category**: map root cause device_type to ExpertiseCategory using `DEVICE_TYPE_TO_EXPERTISE`:
  ```
  router → ROUTING, switch → SWITCHING, olt → OPTICAL, server → SERVERS,
  firewall → FIREWALL, power_feed → POWER, duct → INFRASTRUCTURE
  ```
- **severity**: highest alarm severity among all incidents in the group
- **root_cause_id**: top RCA candidate device_id (highest confidence across incidents)

### Grouping edge cases

| Case | Handling |
|------|---------|
| Two incidents share a device | Merge (Union-Find) |
| Same RCA candidate | Merge |
| RCA candidates are topology neighbors | Merge |
| RCA not ready yet | Group by shared devices only |
| Low RCA confidence | Still merge if same candidate |
| Shared device but maybe unrelated | Merge anyway — safer mistake for a NOC |
| New incident related to previous window | Cooldown check adds to existing group |
| Single incident, no relations | Its own group of 1 |
| All resolved before window | Skip, do nothing |
| No incidents in window | Skip |
| Window boundary split (cascade across two windows) | Cooldown check in next window catches it |

---

## Assignment algorithm

File: `backend/app/services/escalation_assigner.py`

### How it works (plain English)

For each group, find ALL device types involved → these are the "skills needed". Compare against each on-shift engineer's expertise tags. The engineer with the **most overlap (intersection)** gets the group. Ties broken by **least loaded** (fewest active groups).

### Step by step

```
1. Find on-shift engineers:
   Query shifts where day_of_week = today AND start_time <= now < end_time

2. For each group:
   a. Collect all device types from group's device_ids
   b. Map to expertise categories (router → "routing", etc.)
   c. skills_needed = set of categories

3. For each on-shift engineer:
   intersection_score = len(engineer.expertise ∩ skills_needed)

4. Sort engineers by: intersection_score DESC, active_groups ASC

5. Assign to top engineer. Increment their active count.

6. If all scores = 0 (nobody matches):
   Assign to least loaded on-shift engineer.

7. If no engineers on shift (config gap):
   Assign to any active engineer. Log warning.
```

### Assignment edge cases

| Case | Handling |
|------|---------|
| Multiple engineers match | Highest intersection wins, tie → least loaded |
| Nobody matches | Least loaded on-shift engineer |
| All groups match one engineer | Correct. They delegate to juniors. |
| Only one engineer on shift | Gets everything |
| No engineers on shift | Fallback to any active engineer + warning |

---

## Notification service

File: `backend/app/services/escalation_notifier.py`

### Email (Jinja2 + httpx → SendGrid)

Template: `backend/app/templates/escalation_email.html`

Each engineer gets ONE email with ALL their assigned groups. Content per group:
- Severity badge (color-coded: critical=red, major=orange, warning=yellow)
- Root cause device + confidence %
- Affected device count
- Incident table (ID, devices, alarm type)
- Recommended actions (from Copilot ticket draft if available)
- Dashboard link (direct to incident detail page)

Send via httpx POST to SendGrid API.

### Voice call (ElevenLabs TTS + Twilio)

Two-step process:

**Step 1 — Generate audio:** Build message text dynamically, call ElevenLabs TTS API → get audio file.

Message format:
```
"Hello, this is NOC Incident Commander.
You have {N} incident group(s) assigned to you.
Group 1 is a {severity} {category} affecting {device_count} devices.
[Group 2 is a ...]
Details have been sent to your email. Thank you."
```

**Step 2 — Make call:** Use Twilio Voice API, play the audio when engineer picks up. Register status callback webhook.

### One call per engineer, not per group

If an engineer has 3 groups, they get ONE call summarizing all 3, and ONE email with all 3.

---

## Retry + emergency escalation

File: `backend/app/services/escalation_retrier.py`

### Retry flow

```
Call fails (Twilio webhook: "no-answer" / "busy" / "failed")
  │
  ├─ Check: are incidents still active? If all resolved → cancel, done
  │
  ├─ Check: is there a newer window's groups pending for this engineer?
  │   If yes → merge into one call message
  │
  ├─ attempt < max_retries?
  │   ├─ YES → schedule APScheduler one-off job (M minutes from now)
  │   └─ NO  → call emergency contact once → mark "escalated" → done
  │
  └─ Twilio webhook handles next attempt's result
```

### Emergency contact

- Uses engineer.emergency_contact phone number
- ONE attempt only. No retries on emergency.
- Picked up or not → mark groups as "escalated" → done

### Cancellation on resolve

When an incident is approved/rejected:
- Find all escalation_groups containing that incident
- If all incidents in a group are resolved → cancel pending retry jobs → mark group "resolved"

Hook into existing `approve_incident` and `reject_incident` endpoints.

---

## Scheduler setup

File: `backend/app/services/escalation_scheduler.py`

APScheduler AsyncIOScheduler integrated into FastAPI lifespan:

```python
# main.py lifespan additions:
scheduler = AsyncIOScheduler()

# In lifespan:
if config.is_enabled:
    scheduler.add_job(run_escalation_window, trigger="interval",
                      minutes=config.window_interval_min, id="escalation_window",
                      max_instances=1)   # ← CRITICAL: prevents overlapping runs
    scheduler.start()

# On shutdown:
scheduler.shutdown(wait=False)
```

**`max_instances=1` is critical.** If a window run takes longer than the interval (e.g., ElevenLabs TTS is slow), APScheduler would start a second run while the first is still going. Both would process the same incidents → duplicate calls. `max_instances=1` prevents this — the overlapping run is skipped.

**Known limitation for buildathon:** APScheduler's default `MemoryJobStore` loses all retry jobs on server restart. If the server crashes during retry attempt 3 of 5, the retry vanishes and the engineer never gets called again. For production, switch to `SQLAlchemyJobStore` to persist jobs to the database. For the buildathon, this is acceptable.

Runtime config changes (admin updates interval via API) reschedule the job:
```python
scheduler.reschedule_job("escalation_window", trigger="interval", minutes=new_interval)
```

Retry calls are scheduled as one-off APScheduler jobs:
```python
scheduler.add_job(retry_call, trigger="date",
                  run_date=now + timedelta(minutes=retry_interval),
                  args=[engineer_id, group_ids, attempt+1],
                  id=f"retry_{engineer_id}_{attempt+1}")
```

---

## API endpoints

File: `backend/app/api/escalation.py`
Mount: `api_router.include_router(escalation_router, prefix="/escalation", tags=["escalation"])`

```
Engineer management:
  POST   /api/escalation/engineers           Create engineer
  GET    /api/escalation/engineers           List all
  GET    /api/escalation/engineers/{id}      Get one
  PUT    /api/escalation/engineers/{id}      Update
  DELETE /api/escalation/engineers/{id}      Soft delete (is_active=false)

Shift management:
  POST   /api/escalation/shifts             Create shift
  GET    /api/escalation/shifts             List all
  GET    /api/escalation/shifts/current     Get on-shift engineers right now
  PUT    /api/escalation/shifts/{id}        Update
  DELETE /api/escalation/shifts/{id}        Delete
  POST   /api/escalation/shifts/validate    Validate no gaps in coverage

Escalation config:
  GET    /api/escalation/config             Get current config
  PUT    /api/escalation/config             Update (also reschedules window)

Trigger + status:
  POST   /api/escalation/trigger            Manual trigger (for demo)
  POST   /api/escalation/trigger?simulate=true   Simulate (no real calls/emails)
  GET    /api/escalation/groups             List all groups
  GET    /api/escalation/groups/{id}        Group detail + call logs
  GET    /api/escalation/calls              All call logs

Twilio webhook (called by Twilio, not frontend):
  POST   /api/escalation/call-status        Call status callback
```

---

## Environment variables

Add to `.env`:

```
TWILIO_ACCOUNT_SID=your_sid
TWILIO_AUTH_TOKEN=your_token
TWILIO_PHONE_NUMBER=+1XXXXXXXXXX
ELEVENLABS_API_KEY=your_key
ELEVENLABS_VOICE_ID=your_voice_id
SENDGRID_API_KEY=your_key
SENDGRID_FROM_EMAIL=noc@example.com
ESCALATION_ENABLED=true
ESCALATION_BASE_URL=https://your-domain.com
```

Add to `config.py` Settings class. **CRITICAL**: every field MUST have an empty-string default. The existing config pattern (`config.py:20-32`) gives all fields defaults so the app starts without a full `.env` file. If we add required fields, the ENTIRE app crashes (not just escalation) — breaking War Room, incidents, copilot, etc. for all developers.

```python
# Escalation settings — all default to empty so the app starts without them
twilio_account_sid: str = ""
twilio_auth_token: str = ""
twilio_phone_number: str = ""
elevenlabs_api_key: str = ""
elevenlabs_voice_id: str = ""
sendgrid_api_key: str = ""
sendgrid_from_email: str = ""
escalation_enabled: bool = False    # disabled by default, enable in .env
escalation_base_url: str = ""
```

The escalation service checks these at runtime — if any are empty when `escalation_enabled=True`, log a warning and fall back to simulation mode.

**Implementation note:** The existing `config.py` constructs `Settings` eagerly at module level by passing `_resolve()` values to the constructor: `settings = Settings(database_url=_resolve(...), ...)`. The new escalation fields need matching `_resolve()` calls in that constructor, not just class-level defaults, otherwise the `.env` → env var fallback chain is bypassed. Follow the existing pattern:
```python
settings = Settings(
    ...existing fields...
    twilio_account_sid=_resolve("TWILIO_ACCOUNT_SID"),
    twilio_auth_token=_resolve("TWILIO_AUTH_TOKEN"),
    # ... etc
)
```

---

## The window process (main orchestration)

File: `backend/app/services/escalation_window.py`

This is the function APScheduler calls every N minutes:

```
async run_escalation_window():

  1. COLLECT new incidents since last window
     Query IncidentModel: created_at > last_window AND status NOT IN (approved, rejected)
     If none → skip

  2. LOAD details for each incident
     CandidateModel (RCA candidate, device_type, confidence)
     AlarmStormModel (device_ids)

  3. COOLDOWN CHECK against active groups from previous windows
     Shared devices or same RCA → add to existing group, send update email
     Remaining incidents → continue

  4. GROUP remaining incidents
     escalation_grouper.group_incidents(incidents, topology_graph)

  5. ASSIGN groups to on-shift engineers
     escalation_assigner.assign_groups(groups, on_shift_engineers)
     Save EscalationGroupModel rows

  6. NOTIFY each engineer (one email + one call per engineer)
     Check: is there already an active call sequence to this engineer?
     YES → add new groups to pending, update email, no new call loop
     NO  → send email, start call sequence

  7. LOG timeline events per incident: "Escalated to {engineer} in group {group_id}"

  8. BROADCAST via WebSocket to frontend

  9. Update last_window_time
```

---

## New files summary

```
backend/app/
├── models/escalation.py          5 models (Engineer, Shift, Group, Call, Config)
├── schemas/escalation.py         All Pydantic schemas
├── services/
│   ├── escalation_window.py      Main orchestration (APScheduler entry point)
│   ├── escalation_grouper.py     Grouping algorithm (Union-Find + topology)
│   ├── escalation_assigner.py    Assignment algorithm (expertise intersection)
│   ├── escalation_notifier.py    Email (Jinja2+SendGrid) + Voice (ElevenLabs+Twilio)
│   ├── escalation_retrier.py     Retry logic + emergency contact
│   └── escalation_scheduler.py   APScheduler setup + runtime config
├── api/escalation.py             All REST endpoints
└── templates/
    └── escalation_email.html     Jinja2 email template
```

Changes to existing files:
- `schemas/__init__.py` — add `FIREWALL` to `DeviceType`, add `ExpertiseCategory`, `EscalationGroupStatus`, `EscalationCallStatus` enums
- `config.py` — add Twilio, ElevenLabs, SendGrid settings (all with empty defaults)
- `main.py` — import escalation models, add scheduler to lifespan
- `api/router.py` — mount escalation router
- `api/incidents.py` — hook approve/reject to cancel pending retries
- `services/topology_generator.py` — extract `load_topology_graph(db)` as a public function (currently private in `api/incidents.py`)
- `api/incidents.py` — update `_load_topology_graph` to call the extracted public version
- Alembic migration — add index on `IncidentModel.created_at`, create all new tables

---

## Implementation order

Each phase is independently testable.

### Phase 1: Data layer
1. Create `models/escalation.py` — all 5 models
2. Create `schemas/escalation.py` — all schemas
3. Run Alembic migration
4. Register models in `main.py`

### Phase 2: Engineer + shift management
5. Engineer CRUD endpoints
6. Shift CRUD + gap validation
7. Config GET/PUT endpoints
8. Mount router in `api/router.py`

### Phase 3: Grouping algorithm
9. Implement `escalation_grouper.py` with Union-Find
10. Tests: single incident, unrelated, related, missing RCA, cooldown check

### Phase 4: Assignment algorithm
11. Implement `escalation_assigner.py` with intersection scoring
12. Tests: single match, tie-break, no match, all-to-one

### Phase 5: Notification
13. Create Jinja2 email template
14. Implement email generation + SendGrid sending
15. ElevenLabs TTS integration
16. Twilio voice call integration
17. Call-status webhook endpoint

### Phase 6: Retry + escalation
18. Implement retry logic with APScheduler one-off jobs
19. Emergency contact call
20. Hook into approve/reject to cancel retries

### Phase 7: Window orchestration
21. Implement `escalation_window.py` (main process)
22. Implement `escalation_scheduler.py` (APScheduler setup)
23. Manual trigger endpoint `POST /api/escalation/trigger`
24. Integrate scheduler into `main.py` lifespan

### Phase 8: Integration + demo
25. WebSocket broadcast for escalation events
26. Timeline events for escalation actions
27. Simulation mode (`?simulate=true`)
28. End-to-end test: alarm → storm → incident → window → group → assign → email → call

---

## Demo mode

For the buildathon demo, simulation mode ensures the flow works without external services:

```
POST /api/escalation/trigger?simulate=true
```

When simulate=true:
- Grouping and assignment run with real logic
- Email is generated and pushed to dashboard via WebSocket (not sent via SendGrid)
- Call is simulated: status immediately set to "completed" (or "no-answer" to demo retry)
- All DB records created normally
- Timeline events logged normally

This ensures the demo works even without internet or external service credentials.

### Twilio webhook: public URL requirement

The `POST /api/escalation/call-status` webhook must be reachable from the internet — Twilio sends HTTP callbacks to it after each call. During local development on `localhost:8000`, Twilio can't reach it.

**Solutions:**
- **For development:** Use `ngrok` to tunnel localhost (`ngrok http 8000`) and set the tunnel URL as `ESCALATION_BASE_URL`
- **For buildathon demo with simulation mode:** Not needed — simulation bypasses Twilio entirely
- **For production:** Deploy the backend to a server with a public URL

---

## All edge cases with examples

This section covers every case the system can encounter, with a concrete example and the exact expected behavior for each. Use this as a test plan during implementation.

### Reference setup for all examples

```
Network topology:
  CR-01 (core router) ── CR-02 (core router)
    │                       │
  AGG-01 (agg switch)    AGG-02 (agg switch)
    │                       │
  ACC-01 (access switch)  ACC-02 (access switch)
    │                       │
  SRV-01 (server)        SRV-02 (server)

  FW-01 (firewall) ── AGG-03 (agg switch) ── ACC-03 (access switch) ── SRV-03 (server)

Engineers on shift (8 AM – 4 PM):
  Ravi:   expertise = [routing, switching],  phone = +91-1111111111, emergency = +91-9999999999
  Priya:  expertise = [firewall, switching], phone = +91-2222222222, emergency = +91-8888888888
  Amit:   expertise = [routing, servers],   phone = +91-3333333333, emergency = +91-7777777777

Config: window = 5 min, retry = 3 min, max_retries = 5
```

---

### Case 1: No incidents in window

**Scenario:** Window fires at 2:05 AM. No new incidents since 2:00 AM.

**Expected behavior:**
```
Window fires → query incidents since last window → 0 results → SKIP
No grouping. No assignment. No calls. No emails. Done.
```

---

### Case 2: One incident, one group

**Scenario:** CR-01 crashes at 2:01 AM. Storm detected. INC-001 created.

```
INC-001:
  devices = [CR-01, AGG-01, ACC-01, SRV-01]
  RCA candidate = CR-01 (87% confidence)
```

**Expected behavior:**
```
Window fires at 2:05 AM → 1 incident found

GROUPING:
  Only 1 incident → 1 group, nothing to compare
  Group 1: [INC-001], category = routing (CR-01 is a router)

ASSIGNMENT:
  skills_needed = {routing, switching, servers}  (devices include router, switches, server)
  Ravi:  [routing, switching] ∩ {routing, switching, servers} = 2 matches
  Priya: [firewall, switching] ∩ {routing, switching, servers} = 1 match
  Amit:  [routing, servers]   ∩ {routing, switching, servers} = 2 matches
  Tie: Ravi and Amit both have 2. Both have 0 active groups.
  → Assign to first match → Ravi

NOTIFY:
  → Email Ravi: Group 1 details
  → Call Ravi: "You have 1 incident group, a critical router failure affecting 4 devices"
  → Done ✅
```

---

### Case 3: Multiple unrelated incidents

**Scenario:** CR-01 crashes at 2:01 AM. FW-01 has config error at 2:03 AM. Completely unrelated.

```
INC-001:
  devices = [CR-01, AGG-01, ACC-01, SRV-01]
  RCA = CR-01 (87%), device_type = router

INC-002:
  devices = [FW-01, AGG-03, SRV-03]
  RCA = FW-01 (91%), device_type = firewall
```

**Expected behavior:**
```
Window fires at 2:05 AM → 2 incidents

GROUPING:
  INC-001 vs INC-002:
    Shared devices? CR-01,AGG-01,ACC-01,SRV-01 ∩ FW-01,AGG-03,SRV-03 → NONE
    Same RCA? CR-01 vs FW-01 → NO
    RCA neighbors? CR-01 and FW-01 not directly connected → NO
  → Separate groups

  Group 1: [INC-001], category = routing
  Group 2: [INC-002], category = firewall

ASSIGNMENT:
  Group 1 skills_needed = {routing, switching, servers}
    Ravi: 2 matches, Priya: 0, Amit: 2 → Ravi (first match)

  Group 2 skills_needed = {firewall, switching, servers}
    Ravi: 1 match (switching), Priya: 1 match (firewall), Amit: 1 match (servers)
    Tie at 1. Ravi has 1 active group, Priya has 0, Amit has 0.
    → Priya (least loaded among tied)

NOTIFY:
  → Email Ravi: Group 1 | Email Priya: Group 2
  → Call Ravi: "1 group, router failure" | Call Priya: "1 group, firewall error"
  → Done ✅
```

---

### Case 4: Multiple related incidents (same root cause)

**Scenario:** CR-01 crashes. Cascading failure creates 2 storms seconds apart.

```
INC-001:
  devices = [CR-01, AGG-01, ACC-01]
  RCA = CR-01 (87%)

INC-002:
  devices = [AGG-02, ACC-02, SRV-02]  (downstream of CR-01 but different storm)
  RCA = CR-01 (72%)

INC-003:
  devices = [ACC-01, SRV-01]  (further cascade from same failure)
  RCA = ACC-01 (52%)  (RCA picked wrong candidate due to low confidence)
```

**Expected behavior:**
```
Window fires → 3 incidents

GROUPING:
  INC-001 vs INC-002:
    Shared devices? → NONE
    Same RCA? CR-01 vs CR-01 → YES → MERGE

  INC-001 vs INC-003:
    Shared devices? ACC-01 is in both → YES → MERGE

  INC-002 already merged with INC-001, INC-003 already merged with INC-001
  → All three in one group via Union-Find

  Group 1: [INC-001, INC-002, INC-003]
  Root cause: CR-01 (highest confidence = 87%)
  Category: routing
  All devices: CR-01, AGG-01, AGG-02, ACC-01, ACC-02, SRV-01, SRV-02

ASSIGNMENT:
  skills_needed = {routing, switching, servers}
  Ravi: 2, Amit: 2, Priya: 0 → Ravi

NOTIFY:
  → ONE email to Ravi with all 3 incidents in one group
  → ONE call: "1 group, critical router failure affecting 7 devices"
  → Done ✅
```

---

### Case 5: Shared device but possibly unrelated incidents

**Scenario:** CR-01 crashes (causes ACC-01 alarms). Separately, SRV-01 has a memory leak (also behind ACC-01). Different root causes but ACC-01 is in both.

```
INC-001:
  devices = [CR-01, AGG-01, ACC-01]
  RCA = CR-01 (85%)

INC-002:
  devices = [ACC-01, SRV-01]
  RCA = SRV-01 (70%)
```

**Expected behavior:**
```
GROUPING:
  INC-001 vs INC-002:
    Shared devices? ACC-01 is in both → YES → MERGE

  Group 1: [INC-001, INC-002]

  WHY THIS IS CORRECT:
  Merging is the safer mistake. If we merge two unrelated incidents, Ravi sees
  one extra incident — he quickly realizes "SRV-01 memory leak is separate" and
  handles it. 2 minutes wasted reading.

  If we split and two engineers independently investigate ACC-01, they collide
  and waste 10+ minutes coordinating. Merging when in doubt is always better
  for a NOC.
```

---

### Case 6: RCA not ready when window fires

**Scenario:** INC-003 was created 10 seconds before the window fired. RCA hasn't finished.

```
INC-001:
  devices = [CR-01, AGG-01, ACC-01]
  RCA = CR-01 (87%) ← ready

INC-003:
  devices = [ACC-01, SRV-01]
  RCA = not available yet ← still running
```

**Expected behavior:**
```
GROUPING:
  INC-001 vs INC-003:
    Shared devices? ACC-01 is in both → YES → MERGE
    (didn't even need RCA — shared device was enough)

  Group 1: [INC-001, INC-003]
  Root cause: CR-01 (from INC-001's RCA, since INC-003 has none)

  If INC-003 had NO shared devices with anything:
    → INC-003 becomes its own group of 1
    → Category determined by most common device_type in its devices
    → Assigned normally
    → Later, next window's cooldown check may merge it if RCA finishes
      and points to the same root cause as an existing group
```

---

### Case 7: New incident related to previous window's group

**Scenario:** Window 1 at 2:05 AM created Group 1 (CR-01 failure) assigned to Ravi. At 2:08 AM, ACC-02 starts alarming due to the same failure. Window 2 fires at 2:10 AM.

```
Window 1 (2:05 AM):
  Group 1: [INC-001], root_cause = CR-01, assigned to Ravi, status = "notified"

Window 2 (2:10 AM):
  New incident: INC-004
    devices = [ACC-02, SRV-02]
    RCA = CR-01 (68%)
```

**Expected behavior:**
```
Window 2 fires → INC-004 found

COOLDOWN CHECK:
  Active groups from previous windows: Group 1 (root_cause = CR-01)
  INC-004 RCA = CR-01 → MATCHES Group 1's root_cause → ADD to Group 1

  Group 1 updated: [INC-001, INC-004], devices now include ACC-02, SRV-02

ACTION:
  → Send UPDATE email to Ravi: "1 new incident added to your Group 1"
  → NO new call (Ravi already knows about this group)
  → Done ✅
```

---

### Case 8: Window boundary split (cascade across two windows)

**Scenario:** Failure starts at 2:03 AM. Some alarms in Window 1 (2:00-2:05), more in Window 2 (2:05-2:10).

```
Window 1 (2:05 AM):
  INC-001: devices = [CR-01, AGG-01], RCA = CR-01
  → Group 1 assigned to Ravi

Window 2 (2:10 AM):
  INC-005: devices = [AGG-01, ACC-01, SRV-01], RCA = CR-01
  (same failure, just slower cascade)
```

**Expected behavior:**
```
Window 2 fires → INC-005 found

COOLDOWN CHECK:
  INC-005 shares device AGG-01 with Group 1 → ADD to Group 1
  INC-005 RCA = CR-01, same as Group 1 → CONFIRMED match

  → Update email to Ravi
  → No new call
  → Done ✅

This is exactly Case 7. The cooldown check catches window boundary splits.
```

---

### Case 9: Incidents resolved before window fires

**Scenario:** Storm at 2:01 AM creates INC-001. Auto-healing kicks in at 2:03 AM. All alarms clear. INC-001 status → "approved".

**Expected behavior:**
```
Window fires at 2:05 AM
  → Query incidents: created_at > last_window AND status NOT IN (approved, rejected)
  → INC-001 is "approved" → FILTERED OUT
  → 0 active incidents → SKIP

No calls, no emails. Engineer sleeps peacefully. ✅
```

**What if only SOME alarms cleared:**
```
INC-001 originally had 7 alarms. By 2:05, 4 cleared, 3 still active.
INC-001 status is still "investigating" (not approved/rejected).
→ INCLUDED in grouping. Engineer needs to know about the remaining alarms.
```

---

### Case 10: Engineer picks up the call

**Scenario:** Ravi is assigned Group 1. System calls him.

**Expected behavior:**
```
Twilio calls +91-1111111111
Ravi picks up
ElevenLabs audio plays: "Hello, this is NOC Incident Commander..."
Audio finishes → Twilio hangs up
Twilio webhook → POST /api/escalation/call-status
  CallStatus = "completed"

System:
  → Log call: attempt 1, status "completed"
  → Mark Group 1 status = "notified"
  → Done ✅. No retries needed.
```

---

### Case 11: Engineer doesn't pick up — retry sequence

**Scenario:** Ravi is assigned Group 1. System calls, no answer.

**Expected behavior:**
```
2:05 AM — Call 1 → Twilio webhook: "no-answer"
  → Log call attempt 1
  → Schedule retry: APScheduler one-off job at 2:08 AM

2:08 AM — Call 2 → Twilio webhook: "no-answer"
  → Log call attempt 2
  → Schedule retry at 2:11 AM

2:11 AM — Call 3 → Twilio webhook: "completed" (Ravi picked up!)
  → Log call attempt 3, status "completed"
  → Mark Group 1 status = "notified"
  → Cancel any remaining retry jobs
  → Done ✅
```

---

### Case 12: Max retries exhausted — emergency contact

**Scenario:** Ravi never picks up after 5 retries.

**Expected behavior:**
```
2:05 AM — Call 1 → no-answer
2:08 AM — Call 2 → no-answer
2:11 AM — Call 3 → no-answer
2:14 AM — Call 4 → no-answer
2:17 AM — Call 5 → no-answer  (max retries = 5, exhausted)

2:17 AM — Call Ravi's emergency contact: +91-9999999999
  → ONE call only
  → ElevenLabs audio: "Hello, this is NOC Incident Commander. We were unable
    to reach Ravi Kumar. There is a critical router failure affecting 7 devices.
    Details have been sent to Ravi's email. Thank you."
  → Twilio webhook: "completed" or "no-answer" — doesn't matter

System:
  → Log emergency call
  → Mark Group 1 status = "escalated"
  → Done ✅. Even if emergency contact didn't pick up. Our job is over.
```

---

### Case 13: Phone number wrong or disconnected

**Scenario:** Ravi's phone number is incorrect or his phone is off.

**Expected behavior:**
```
Twilio calls +91-1111111111
Twilio webhook: "failed" (number not reachable)

System treats "failed" same as "no-answer":
  → Log call attempt, status "failed"
  → Schedule retry at next interval
  → Continue retry sequence normally
  → After max retries → emergency contact → done

The system doesn't distinguish between "no answer" and "unreachable".
Both mean: the person didn't get the message. Retry.
```

---

### Case 14: Emergency contact also doesn't pick up

**Scenario:** Ravi never answered (5 retries). Emergency contact also doesn't answer.

**Expected behavior:**
```
After 5 retries to Ravi → call emergency +91-9999999999
Twilio webhook: "no-answer"

System:
  → Log emergency call, status "no-answer"
  → Mark Group 1 status = "escalated"
  → Done ✅

NOT our problem anymore. We tried:
  ✅ 5 calls to Ravi
  ✅ 1 call to emergency contact
  ✅ Email was sent at the beginning
Our responsibility ends here.
```

---

### Case 15: New window fires during active retry

**Scenario:** Window 1 assigned Group 1 to Ravi. Retries are ongoing. Window 2 fires with new incidents that also go to Ravi.

```
2:05 AM — Window 1: Group 1 (routing) → Ravi. Call 1 → no-answer
2:08 AM — Retry 1 → no-answer
2:10 AM — Window 2: Group 2 (switching) → also matches Ravi
```

**Expected behavior:**
```
Window 2 fires → Group 2 assigned to Ravi

CHECK: is there an active call sequence to Ravi? → YES (retrying Group 1)

ACTION:
  → Send UPDATED email to Ravi: now includes Group 1 + Group 2
  → Add Group 2 to Ravi's pending call list
  → Do NOT start a second call loop
  → Next retry at 2:11 AM will cover BOTH groups

2:11 AM — Retry 2:
  Audio message: "You have 2 incident groups. A critical router failure
  and a switch issue. Check your email."
  → If Ravi picks up → both groups notified → done
  → If no answer → retry continues for both groups together

This prevents Ravi's phone ringing twice at the same time.
```

**What if Group 2 goes to a DIFFERENT engineer (Priya)?**
```
Window 2: Group 2 (firewall) → Priya
Is there an active call sequence to Priya? → NO

→ Email Priya: Group 2
→ Start NEW call sequence to Priya
→ Ravi's retry continues independently
→ Two independent call sequences, two different engineers. No conflict.
```

---

### Case 16: Incident resolves during retry sequence

**Scenario:** Group 1 has INC-001. Ravi didn't pick up. While retries are running, another engineer approves INC-001 from the dashboard.

**Expected behavior:**
```
2:05 AM — Group 1 [INC-001] → Ravi. Call 1 → no-answer
2:08 AM — Retry 1 → no-answer
2:09 AM — Someone approves INC-001 on the dashboard

approve_incident() is called:
  → INC-001 status → "approved"
  → Check escalation_groups containing INC-001
  → Group 1 has only INC-001, and it's now resolved
  → Cancel pending APScheduler retry job "retry_ravi_2"
  → Mark Group 1 status = "resolved"

2:11 AM — Retry 2 was scheduled here but it's been cancelled
→ No more calls to Ravi. ✅
```

**What if the group has multiple incidents and only one resolves:**
```
Group 1: [INC-001, INC-003]
INC-001 gets approved. INC-003 is still active.
→ Group still has an active incident → DO NOT cancel retries
→ Continue calling Ravi for INC-003
→ Updated email sent: "INC-001 resolved. INC-003 still active."
```

---

### Case 17: Expertise matching — highest intersection wins

**Scenario:** Group has router + switch + server devices.

```
Group 1:
  devices = [CR-01 (router), AGG-01 (switch), ACC-01 (switch), SRV-01 (server)]
  skills_needed = {routing, switching, servers}

Engineers:
  Ravi:  expertise = [routing, switching]       → intersection = 2
  Priya: expertise = [firewall, switching]       → intersection = 0
  Amit:  expertise = [routing, switching, servers] → intersection = 3
```

**Expected behavior:**
```
Amit has the highest intersection (3) → Amit gets Group 1

Amit understands ALL device types in the group. He can look at the router,
the switches, and the server and understand everything. Best fit.
```

---

### Case 18: Expertise matching — tie broken by load

**Scenario:** Two engineers match equally.

```
Group 1: skills_needed = {routing, switching}

Ravi:  expertise = [routing, switching]  → intersection = 2, active groups = 1
Amit:  expertise = [routing, switching]  → intersection = 2, active groups = 0
```

**Expected behavior:**
```
Tie: both have intersection = 2
Tiebreak: Amit has 0 active groups, Ravi has 1
→ Amit gets Group 1 (least loaded)
```

---

### Case 19: Partial expertise match — nobody has the primary skill

**Scenario:** An OLT failure. Nobody has optical expertise, but some engineers have switching (the secondary device in the group).

```
Group 1:
  devices = [OLT-01 (olt), AGG-01 (switch)]
  skills_needed = {optical, switching}

Ravi:  expertise = [routing, switching]       → intersection = 1 (switching)
Priya: expertise = [firewall, switching]      → intersection = 1 (switching)
Amit:  expertise = [routing, servers]         → intersection = 0
```

**Expected behavior:**
```
Nobody has optical. But Ravi and Priya both match switching (intersection = 1).
Tie at 1 → tiebreak by least loaded.
Ravi has 0 active groups, Priya has 0 → first match → Ravi gets Group 1

If ALL had 0 intersection (e.g. skills_needed = {optical} only):
  → Assign to least loaded on-shift engineer
  → They're senior, they'll figure it out
```

---

### Case 20: All groups match one engineer

**Scenario:** Three groups, all routing/switching. Only Ravi has that expertise.

```
Group 1: skills_needed = {routing}       → Ravi: 1, Priya: 0, Amit: 1
Group 2: skills_needed = {switching}     → Ravi: 1, Priya: 0, Amit: 0
Group 3: skills_needed = {routing}       → Ravi: 1, Priya: 0, Amit: 1
```

**Expected behavior:**
```
Group 1 → Ravi (tied with Amit, both 0 active, first match)
Group 2 → Ravi (only match)
Group 3 → Amit (tied with Ravi, but Ravi now has 2 active, Amit has 0)

Result: Ravi gets 2 groups, Amit gets 1, Priya gets 0

If ALL three only matched Ravi:
  → Ravi gets all 3. That's correct.
  → He can delegate to his juniors. Not our problem.
  → ONE call, ONE email covering all 3 groups.
```

---

### Case 21: Only one engineer on shift

**Scenario:** Night shift. Only Ravi is on duty. 3 incident groups fire.

**Expected behavior:**
```
Group 1 (routing)   → Ravi (only option)
Group 2 (firewall)  → Ravi (only option)
Group 3 (server)    → Ravi (only option)

→ ONE email to Ravi with all 3 groups
→ ONE call: "You have 3 incident groups..."

Grouping still matters because the email organizes incidents by group.
Ravi can see: "Groups 1 and 2 might be related, Group 3 is separate."
```

---

### Case 22: No engineers on shift (config gap)

**Scenario:** 3 AM. The shift schedule has a gap — nobody configured for 12AM-8AM.

**Expected behavior:**
```
Window fires → incidents found → need to assign

get_on_shift_engineers(3 AM) → returns EMPTY

PREVENTION:
  The shift API validates coverage when saving. This shouldn't happen.
  POST /api/escalation/shifts/validate returns:
    { "valid": false, "gaps": ["Monday 00:00-08:00", "Tuesday 00:00-08:00"] }
  Admin cannot save until gaps are filled.

FALLBACK (if it happens anyway, e.g. bug, timezone issue):
  → Query ALL active engineers regardless of shift
  → Assign using normal algorithm
  → Log WARNING: "No engineers on shift at 03:00. Using fallback."
  → Email + call proceeds normally
```

---

### Case 23: Shift ends during retry sequence

**Scenario:** Ravi's shift ends at 4:00 PM. Retries for Group 1 are still active.

```
3:55 PM — Window fires. Group 1 → Ravi (on shift until 4 PM)
3:55 PM — Call 1 → no-answer
3:58 PM — Retry 1 → no-answer
4:00 PM — Ravi's shift ends. Priya's shift starts.
4:01 PM — Retry 2 → ???
```

**Expected behavior:**
```
4:01 PM — Retry 2 → STILL CALL RAVI (not Priya)

WHY: The incidents were assigned to Ravi during his shift. He is the responsible
person. Switching to Priya mid-retry creates confusion:
  - Priya gets a call about incidents she has no context on
  - Ravi got the email but Priya didn't
  - Nobody knows who owns what

We keep calling Ravi. If he never answers → emergency contact → done.
The email is in Ravi's inbox. The responsibility was his.
```

---

### Case 24: One call per engineer, not per group

**Scenario:** Window fires. Ravi gets 3 groups.

```
Group 1: routing failure, 7 devices (critical)
Group 2: switch issue, 2 devices (warning)
Group 3: server problem, 1 device (minor)
```

**Expected behavior:**
```
WRONG: 3 separate calls to Ravi
  Call 1: "You have a routing failure..."
  Call 2: "You have a switch issue..."
  Call 3: "You have a server problem..."
  (Ravi's phone rings 3 times in a row. At 3 AM. Infuriating.)

CORRECT: 1 call to Ravi
  "Hello, this is NOC Incident Commander. You have 3 incident groups
  assigned to you. Group 1 is a critical router failure affecting 7
  devices. Group 2 is a warning-level switch issue affecting 2 devices.
  Group 3 is a minor server problem affecting 1 device. Details have
  been sent to your email. Thank you."

  ONE email with all 3 groups.
  ONE call summarizing all 3.
  Done. ✅
```

---

### Case 25: Email content and timing

**Scenario:** Window fires at 2:05 AM. Copilot analysis finished for INC-001 but not for INC-003.

```
INC-001: RCA ready, Copilot severity = P1, ticket draft = ready
INC-003: RCA ready, Copilot still running (severity/ticket not ready)
```

**Expected behavior:**
```
Email for Ravi at 2:05 AM:

  GROUP 1 — Router failure (Critical)
  Root cause: CR-01 (87% confidence)
  Devices: 7 affected
  Severity: P1 — Critical  ← from Copilot
  Incidents:
    • INC-001: CR-01, AGG-01, ACC-01... — link_down
    • INC-003: ACC-01, SRV-01 — connectivity_loss
  Recommended actions:
    1. Check CR-01 physical connectivity  ← from Copilot ticket draft
    2. Verify BGP/OSPF neighbor state
  [Open in Dashboard →]

For INC-003 where Copilot hasn't finished:
  → Include basic incident info (devices, alarm type)
  → Skip severity and recommended actions (not available yet)
  → Dashboard link goes to incident detail page (always has latest data)

The email includes what's available NOW. The dashboard is the source of truth
and always shows the latest Copilot analysis.
```

---

### Case 26: Complete end-to-end flow example

**Scenario:** A full realistic scenario showing every step.

```
SETUP:
  It's 2:00 AM. Night shift.
  Ravi (routing, switching) and Priya (firewall, switching) are on shift.
  Window interval: 5 min. Retry interval: 3 min. Max retries: 5.

2:01:00 AM — CR-01 crashes
  Alarms: CR-01 link_down, AGG-01 uplink_lost, ACC-01 uplink_lost,
           SRV-01 unreachable, AGG-02 uplink_lost, SRV-02 unreachable
  → Storm-001 detected → INC-001 created
  → RCA: CR-01 (87%)

2:01:30 AM — Cascade continues
  Alarms: ACC-02 uplink_lost, SRV-02 timeout
  → Storm-002 detected → INC-002 created
  → RCA: CR-01 (72%)

2:03:00 AM — Unrelated: FW-01 config error
  Alarms: FW-01 config_error, AGG-03 policy_violation, SRV-03 blocked
  → Storm-003 detected → INC-003 created
  → RCA: FW-01 (91%)

2:05:00 AM — WINDOW 1 FIRES

  STEP 1 — COLLECT: 3 new incidents (INC-001, INC-002, INC-003)

  STEP 2 — FILTER: all are "investigating" → all included

  STEP 3 — COOLDOWN: no previous groups exist → skip

  STEP 4 — GROUP:
    INC-001 vs INC-002: same RCA (CR-01) → MERGE
    INC-001 vs INC-003: no shared devices, different RCA, not neighbors → SEPARATE
    Group 1: [INC-001, INC-002], root_cause=CR-01, category=routing, severity=critical
    Group 2: [INC-003], root_cause=FW-01, category=firewall, severity=major

  STEP 5 — ASSIGN:
    Group 1 (routing): Ravi=2 matches, Priya=0, → Ravi
    Group 2 (firewall): Ravi=0, Priya=1 match → Priya

  STEP 6 — NOTIFY:
    Email Ravi: Group 1 (CR-01 failure, 6 devices, 2 incidents)
    Email Priya: Group 2 (FW-01 error, 3 devices, 1 incident)
    Call Ravi: "1 group, critical router failure, 6 devices"
    Call Priya: "1 group, major firewall error, 3 devices"

  STEP 7 — Ravi picks up. Done for Ravi. ✅
           Priya doesn't pick up. Schedule retry at 2:08 AM.

2:08:00 AM — Retry 1 to Priya → no-answer. Schedule retry at 2:11 AM.

2:09:00 AM — New alarm: ACC-02 starts flapping (related to CR-01 crash)
  → Storm-004 → INC-004 created
  → RCA: CR-01 (65%)

2:10:00 AM — WINDOW 2 FIRES

  STEP 1 — COLLECT: INC-004

  STEP 3 — COOLDOWN:
    INC-004 RCA = CR-01, matches Group 1 root_cause → ADD to Group 1
    → Send update email to Ravi: "INC-004 added to your Group 1"
    → No new call (Ravi already acknowledged Group 1)

2:11:00 AM — Retry 2 to Priya → no-answer. Schedule retry at 2:14 AM.
2:14:00 AM — Retry 3 to Priya → no-answer. Schedule retry at 2:17 AM.
2:17:00 AM — Retry 4 to Priya → no-answer. Schedule retry at 2:20 AM.
2:20:00 AM — Retry 5 to Priya → no-answer. MAX RETRIES EXHAUSTED.

2:20:00 AM — Call Priya's emergency contact: +91-8888888888
  → "We were unable to reach Priya. There is a major firewall error..."
  → Emergency contact picks up (or doesn't — doesn't matter)
  → Mark Group 2 status = "escalated"
  → Done ✅

FINAL STATE:
  Group 1: [INC-001, INC-002, INC-004] → Ravi → status: notified ✅
  Group 2: [INC-003] → Priya → status: escalated ✅
  Calls made: 1 to Ravi (picked up), 5 to Priya (no answer), 1 to emergency
  Emails: 2 to Ravi (original + update), 1 to Priya
```
