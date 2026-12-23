# Feature E — Prompt 07: Window Orchestration, Scheduler, and Full Integration

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec. Pay special attention to:
- "The window process (main orchestration)" section — the 9-step flow
- "Scheduler setup" section — APScheduler configuration
- "Demo mode" section
- "Codebase patterns the escalation feature must respect" — especially points 2, 3, 4, 6
- Case 26 (complete end-to-end flow)

Then read ALL of these files — you are integrating everything together:
1. `backend/app/services/escalation_grouper.py` — grouping algorithm (already created)
2. `backend/app/services/escalation_assigner.py` — assignment algorithm (already created)
3. `backend/app/services/escalation_notifier.py` — email + voice (already created)
4. `backend/app/services/escalation_retrier.py` — retry + emergency (already created)
5. `backend/app/models/escalation.py` — all escalation models
6. `backend/app/models/incident.py` — IncidentModel, CandidateModel
7. `backend/app/models/alarm.py` — AlarmStormModel
8. `backend/app/database.py` — async_session (for manual session creation)
9. `backend/app/main.py` — lifespan (add scheduler here)
10. `backend/app/api/escalation.py` — existing CRUD endpoints (add trigger + status endpoints)
11. `backend/app/api/incidents.py` — `_load_topology_graph` function to extract
12. `backend/app/services/topology_generator.py` — where extracted function goes
13. `backend/app/api/ws.py` — WebSocket broadcast pattern
14. `backend/app/config.py` — escalation_enabled setting

## What you are building

Phase 7+8: the main window orchestration process, APScheduler integration, manual trigger endpoint, status endpoints, WebSocket broadcast, and timeline events. This ties everything together.

## Tasks

### Task 1: Extract `_load_topology_graph` to a public function

In `backend/app/api/incidents.py`, find the `_load_topology_graph(db)` function.

Move it (or copy + delegate) to `backend/app/services/topology_generator.py` as:
```python
async def load_topology_graph(db: AsyncSession) -> nx.Graph:
```

Update `api/incidents.py` to import and use the extracted version:
```python
from app.services.topology_generator import load_topology_graph
# Replace _load_topology_graph(db) calls with load_topology_graph(db)
```

### Task 2: Create the window orchestration

Create `backend/app/services/escalation_window.py`:

```python
async def run_escalation_window(simulate: bool = False):
    """Main escalation process — called by APScheduler every N minutes."""
    async with async_session() as db:
        # Step 1: Load config
        config_row = await db.execute(select(EscalationConfigModel).where(...))
        config = config_row.scalar_one_or_none()
        if not config or not config.is_enabled:
            return

        # Step 2: Collect new incidents since last window
        cutoff = config.last_window_at or datetime.min.replace(tzinfo=timezone.utc)
        result = await db.execute(
            select(IncidentModel)
            .where(IncidentModel.created_at > cutoff)
            .where(IncidentModel.status.notin_(["approved", "rejected"]))
        )
        incidents = result.scalars().all()
        if not incidents:
            config.last_window_at = datetime.now(timezone.utc)
            await db.commit()
            return

        # Step 3: Batch-load storms and candidates (IN queries!)
        incident_ids = [inc.id for inc in incidents]
        storm_ids = [inc.storm_id for inc in incidents]
        storms = ...  # select AlarmStormModel where id IN storm_ids
        candidates = ...  # select CandidateModel where incident_id IN incident_ids

        # Build lookup maps
        storm_map = {s.id: {"device_ids": s.device_ids} for s in storms}
        candidate_map = {}  # incident_id -> best candidate dict
        for c in candidates:
            if c.incident_id not in candidate_map or c.confidence > candidate_map[c.incident_id]["confidence"]:
                candidate_map[c.incident_id] = {"device_id": c.device_id, "device_type": c.device_type, "confidence": c.confidence}

        # Step 4: Cooldown check against active groups
        active_groups = ...  # select EscalationGroupModel where status NOT IN (resolved)
        added, remaining = cooldown_check(...)

        # Step 5: Group remaining incidents
        topology = await load_topology_graph(db)
        incident_dicts = [{"id": i.id, "status": i.status, "storm_id": i.storm_id} for i in remaining]
        new_groups = group_incidents(incident_dicts, storm_map, candidate_map, topology)

        # Step 6: Assign to on-shift engineers
        engineers = ...  # select active engineers
        shifts = ...  # select all shifts
        on_shift = get_on_shift_engineers(...)
        assignments = assign_groups(...)

        # Step 7: Save EscalationGroupModel rows
        window_id = uuid4().hex[:8]
        for group_data in new_groups:
            engineer_id = assignments.get(group_data["id"])
            model = EscalationGroupModel(
                id=group_data["id"], window_id=window_id,
                incident_ids=group_data["incident_ids"],
                device_ids=group_data["device_ids"],
                # ... all fields ...
                engineer_id=engineer_id,
                status="pending",
            )
            db.add(model)

        # Step 8: Notify each engineer (one call + one email per engineer)
        # Group the groups by assigned engineer
        engineer_groups = {}  # engineer_id -> list of group dicts
        for group_data in new_groups:
            eid = assignments.get(group_data["id"])
            if eid:
                engineer_groups.setdefault(eid, []).append(group_data)

        for eid, groups in engineer_groups.items():
            engineer = ...  # find engineer by id
            if simulate:
                # Log simulation
                pass
            else:
                await notify_engineer(engineer, groups, config, db)

        # Step 9: Log timeline events per incident
        for inc in incidents:
            # Create TimelineEventModel: "Escalated to {engineer} in group {group_id}"
            pass

        # Step 10: Update last_window_at
        config.last_window_at = datetime.now(timezone.utc)
        await db.commit()

        # Step 11: Broadcast via WebSocket (optional)
        # Follow pattern from alarm_processor broadcast

        return {"window_id": window_id, "groups_created": len(new_groups),
                "engineers_notified": len(engineer_groups), "simulation": simulate}
```

CRITICAL GOTCHAS:
- Use `async with async_session() as db:` — NOT `Depends(get_db)` (scheduler context)
- Postgres ARRAY mutation: `group.incident_ids = [*group.incident_ids, new_id]` (NOT `.append()`)
- Batch-load with `IN` queries — do NOT loop per-incident

### Task 3: Create the scheduler

Create `backend/app/services/escalation_scheduler.py`:

```python
from apscheduler.schedulers.asyncio import AsyncIOScheduler

_scheduler: AsyncIOScheduler | None = None

def setup_scheduler(config) -> AsyncIOScheduler:
    global _scheduler
    _scheduler = AsyncIOScheduler()
    _scheduler.add_job(
        run_escalation_window,
        trigger="interval",
        minutes=config.window_interval_min,
        id="escalation_window",
        max_instances=1,  # CRITICAL: prevents overlapping runs
    )
    return _scheduler

def get_scheduler() -> AsyncIOScheduler | None:
    return _scheduler

def reschedule_window(minutes: int):
    if _scheduler:
        _scheduler.reschedule_job("escalation_window", trigger="interval", minutes=minutes)
```

### Task 4: Integrate scheduler into main.py lifespan

Update `backend/app/main.py` lifespan:

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Start escalation scheduler if enabled
    scheduler = None
    if settings.escalation_enabled:
        from app.services.escalation_scheduler import setup_scheduler
        from app.database import async_session
        from app.models.escalation import EscalationConfigModel
        async with async_session() as db:
            from sqlalchemy import select
            result = await db.execute(select(EscalationConfigModel).where(EscalationConfigModel.id == "default"))
            config = result.scalar_one_or_none()
            if config:
                scheduler = setup_scheduler(config)
                scheduler.start()

    yield

    if scheduler:
        scheduler.shutdown(wait=False)
```

### Task 5: Add trigger and status endpoints

Add to `backend/app/api/escalation.py`:

**`POST /trigger`** — manual trigger:
```python
@router.post("/trigger")
async def trigger_escalation(simulate: bool = Query(False)):
    from app.services.escalation_window import run_escalation_window
    result = await run_escalation_window(simulate=simulate)
    return result or {"window_id": None, "groups_created": 0, "engineers_notified": 0, "simulation": simulate}
```

**`GET /groups`** — list all escalation groups:
- Query EscalationGroupModel, return list

**`GET /groups/{id}`** — group detail + call logs:
- Get group, get associated calls, return both

**`GET /calls`** — all call logs:
- Query EscalationCallModel, return list

### Task 6: Update config PUT to reschedule

In the config PUT endpoint, after updating the config:
```python
from app.services.escalation_scheduler import reschedule_window
if "window_interval_min" in update_data:
    reschedule_window(config.window_interval_min)
```

### Task 7: Verify everything works

Run full test suite:
```bash
cd backend && .venv/Scripts/python -m pytest -v
```

Then test manually:
```bash
# 1. Create some engineers
curl -X POST http://localhost:8000/api/escalation/engineers -H "Content-Type: application/json" \
  -d '{"name":"Ravi","phone":"+911111111111","email":"ravi@test.com","expertise":["routing","switching"],"emergency_contact":"+919999999999"}'

# 2. Create shifts
curl -X POST http://localhost:8000/api/escalation/shifts -H "Content-Type: application/json" \
  -d '{"engineer_id":"<ravi_id>","day_of_week":0,"start_time":"00:00","end_time":"24:00"}'
# (create for all 7 days)

# 3. Enable escalation config
curl -X PUT http://localhost:8000/api/escalation/config -H "Content-Type: application/json" \
  -d '{"is_enabled":true,"window_interval_min":5}'

# 4. Trigger manually in simulation mode
curl -X POST "http://localhost:8000/api/escalation/trigger?simulate=true"

# 5. Check groups were created
curl http://localhost:8000/api/escalation/groups

# 6. Check call logs
curl http://localhost:8000/api/escalation/calls
```

## Rules

- Use `async with async_session() as db:` in scheduler functions — NOT `Depends(get_db)`
- `max_instances=1` on the scheduler job is CRITICAL — prevents duplicate processing
- Postgres ARRAY mutation: `[*old_list, new_item]` NOT `.append()`
- Batch-load with `IN` queries — NOT per-incident loops
- Simulation mode is the default when API keys are empty
- The existing test suite (246+ tests) must still pass
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
- If anything is unclear, check `feature-e-escalation-plan.md` — it has the answer
