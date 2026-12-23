# Feature E — Prompt 02: Engineer, Shift, and Config CRUD API

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec. Do NOT skip any section. Then read these files to understand what was already built in Prompt 01:

1. `feature-e-escalation-plan.md` — full spec (READ ALL OF IT)
2. `backend/app/schemas/escalation.py` — Pydantic schemas (already created)
3. `backend/app/models/escalation.py` — ORM models (already created)
4. `backend/app/schemas/__init__.py` — enums including ExpertiseCategory (already updated)
5. `backend/app/api/incidents.py` — existing API pattern (Depends(get_db), HTTPException, router)
6. `backend/app/api/router.py` — where to mount the new router
7. `backend/app/database.py` — get_db dependency
8. `backend/app/config.py` — settings (already updated with escalation fields)

## What you are building

Phase 2: REST endpoints for engineer management, shift management, and escalation config. Follow TDD strictly.

## Tasks

### Task 1: Write tests FIRST

Create `backend/tests/test_api_escalation.py` with these test cases:

**Engineer CRUD:**
- `test_create_engineer` — POST with valid data → 201, returns engineer with id
- `test_create_engineer_invalid_expertise` — POST with expertise=["pizza"] → 422
- `test_list_engineers` — GET returns list
- `test_get_engineer` — GET /{id} returns correct engineer
- `test_get_engineer_not_found` — GET /nonexistent → 404
- `test_update_engineer` — PUT /{id} updates name → 200
- `test_delete_engineer` — DELETE /{id} soft deletes (is_active=false) → 200

**Shift CRUD:**
- `test_create_shift` — POST with valid times → 201
- `test_create_shift_invalid_times` — POST with start_time > end_time → 422
- `test_list_shifts` — GET returns list
- `test_get_current_shifts` — GET /current returns on-shift engineers for current time
- `test_delete_shift` — DELETE /{id} → 200

**Config:**
- `test_get_config_creates_default` — GET /config creates default row if none exists
- `test_update_config` — PUT /config updates interval → 200

**Shift validation:**
- `test_validate_shifts_with_gaps` — POST /validate reports gaps
- `test_validate_shifts_no_gaps` — POST /validate with full coverage → valid: true

Run tests to confirm they FAIL (RED).

### Task 2: Implement the API

Create `backend/app/api/escalation.py`:

```
router = APIRouter()
```

**Engineer endpoints:**
- `POST /` (engineers) — create, generate uuid for id, validate expertise against ExpertiseCategory
- `GET /` (engineers) — list all where is_active=True
- `GET /{id}` — get one, 404 if not found
- `PUT /{id}` — update fields, 404 if not found
- `DELETE /{id}` — set is_active=False, 404 if not found

**Shift endpoints:**
- `POST /shifts` — create, validate start_time < end_time (422 if not), generate uuid
- `GET /shifts` — list all
- `GET /shifts/current` — query shifts matching current day_of_week and time range, return their engineers
- `PUT /shifts/{id}` — update, validate times
- `DELETE /shifts/{id}` — hard delete
- `POST /shifts/validate` — check 24/7 coverage across all days (0-6), report any gaps

**Config endpoints:**
- `GET /config` — return current config, create default row (id="default") if none exists
- `PUT /config` — update config fields

### Task 3: Mount the router

Add to `backend/app/api/router.py` (append at the end):

```python
from app.api.escalation import router as escalation_router
api_router.include_router(escalation_router, prefix="/escalation", tags=["escalation"])
```

### Task 4: Run tests to confirm GREEN

```bash
cd backend && .venv/Scripts/python -m pytest tests/test_api_escalation.py -v
```

Then run the FULL suite to confirm nothing else broke:
```bash
.venv/Scripts/python -m pytest -q
```

## Rules

- Follow TDD: write tests FIRST, confirm RED, implement, confirm GREEN
- Do NOT implement grouping, assignment, notification, or trigger endpoints — those are later prompts
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
- Use `uuid.uuid4().hex[:8]` for ID generation (matches existing pattern in incidents.py)
- Use `Depends(get_db)` for all database access
- Return proper HTTP status codes: 201 for create, 200 for get/update/delete, 404 for not found, 422 for validation errors
