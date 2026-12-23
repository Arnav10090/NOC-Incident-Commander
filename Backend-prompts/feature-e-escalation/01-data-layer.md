# Feature E — Prompt 01: Data Layer (Enums, Models, Schemas, Config)

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec for Feature E. Do NOT skip any section. You need to understand the full system before implementing any part of it. After reading, read these existing files to understand the codebase patterns:

1. `backend/app/schemas/__init__.py` — existing enums (DeviceType, AlarmSeverity, etc.)
2. `backend/app/models/__init__.py` — DeclarativeBase
3. `backend/app/models/incident.py` — existing model pattern (NO FK constraints, plain String columns)
4. `backend/app/models/alarm.py` — another model example (ARRAY(Text) usage)
5. `backend/app/config.py` — existing config pattern (eager construction with `_resolve()`)
6. `backend/app/main.py` — model imports for `Base.metadata.create_all`

## What you are building

Phase 1 of Feature E: the data layer ONLY. No API endpoints, no services, no business logic.

## Tasks

### Task 1: Update `backend/app/schemas/__init__.py`

Add `FIREWALL = "firewall"` to the EXISTING `DeviceType` enum. Add it at the end, do NOT reorder existing values.

Add these NEW enums (after the existing enums, do NOT modify existing ones):

```python
class ExpertiseCategory(str, Enum):
    ROUTING        = "routing"
    SWITCHING      = "switching"
    OPTICAL        = "optical"
    SERVERS        = "servers"
    FIREWALL       = "firewall"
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

### Task 2: Create `backend/app/models/escalation.py`

5 ORM models. Follow EXACT column specs from `feature-e-escalation-plan.md` section "New database models".

Models: EngineerModel, ShiftModel, EscalationGroupModel, EscalationCallModel, EscalationConfigModel.

Critical rules:
- Use `mapped_column` with `String` for all string PKs (uuid generated in Python, not by DB)
- Use `ARRAY(Text)` for list columns (expertise, incident_ids, device_ids)
- NO `ForeignKey()` constraints — use plain `String` columns that reference other tables by convention (this matches the existing codebase pattern — `IncidentModel.storm_id` has no FK)
- Use `DateTime(timezone=True)` for all datetime columns
- Import `Base` from `app.models`

### Task 3: Create `backend/app/schemas/escalation.py`

Pydantic v2 schemas for all API request/response shapes:

- `EngineerCreate`: name, phone, email, expertise (list[ExpertiseCategory]), emergency_contact
- `EngineerUpdate`: all fields optional
- `Engineer`: full response model with id, is_active, created_at
- `ShiftCreate`: engineer_id, day_of_week (0-6), start_time, end_time
- `ShiftUpdate`: all fields optional
- `Shift`: full response with id
- `ShiftGapReport`: valid (bool), gaps (list of dicts with day, start, end)
- `EscalationGroup`: full response model matching EscalationGroupModel columns
- `EscalationCall`: full response model matching EscalationCallModel columns
- `EscalationConfig`: full response model matching EscalationConfigModel columns
- `EscalationConfigUpdate`: window_interval_min, retry_interval_min, max_retries, is_enabled (all optional)
- `EscalationTriggerResponse`: window_id, groups_created, engineers_notified, simulation (bool)

Use `model_config = ConfigDict(from_attributes=True)` on response models.

### Task 4: Update `backend/app/config.py`

Add escalation settings to the Settings class. CRITICAL: every field MUST have an empty-string default. If you add a required field, the ENTIRE app crashes for all developers.

```python
# Add to Settings class:
twilio_account_sid: str = ""
twilio_auth_token: str = ""
twilio_phone_number: str = ""
elevenlabs_api_key: str = ""
elevenlabs_voice_id: str = ""
sendgrid_api_key: str = ""
sendgrid_from_email: str = ""
escalation_enabled: bool = False
escalation_base_url: str = ""
```

Add matching `_resolve()` calls in the `Settings()` constructor at the bottom of the file. Follow the EXACT pattern of the existing fields:

```python
settings = Settings(
    ...existing fields...
    twilio_account_sid=_resolve("TWILIO_ACCOUNT_SID"),
    twilio_auth_token=_resolve("TWILIO_AUTH_TOKEN"),
    twilio_phone_number=_resolve("TWILIO_PHONE_NUMBER"),
    elevenlabs_api_key=_resolve("ELEVENLABS_API_KEY"),
    elevenlabs_voice_id=_resolve("ELEVENLABS_VOICE_ID"),
    sendgrid_api_key=_resolve("SENDGRID_API_KEY"),
    sendgrid_from_email=_resolve("SENDGRID_FROM_EMAIL"),
    escalation_enabled=_resolve("ESCALATION_ENABLED", "false").lower() == "true",
    escalation_base_url=_resolve("ESCALATION_BASE_URL"),
)
```

### Task 5: Update `backend/app/main.py`

Add the model import so tables are auto-created:

```python
import app.models.escalation  # noqa: F401
```

Add it after the existing model imports.

### Task 6: Verify

Run the full test suite to confirm nothing is broken:
```bash
cd backend && .venv/Scripts/python -m pytest -q
```

All existing 246 tests must still pass.

## Rules

- Do NOT create API endpoints — that's Prompt 02
- Do NOT create service files — that's Prompts 03-07
- Do NOT modify any existing model files (topology.py, alarm.py, incident.py, etc.)
- Do NOT add ForeignKey constraints to any model
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
- Match the formatting and style of surrounding code in every file you modify
