# Feature E — Prompt 06: Retry, Emergency Contact, and Resolution Cancellation

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec. Pay special attention to:
- "Retry + emergency escalation" section
- "Cancellation on resolve" section
- Cases 11 through 16 in "All edge cases with examples"
- Case 23 (shift ends during retry)

Then read these files:
1. `backend/app/services/escalation_notifier.py` — make_call, generate_call_script, generate_tts_audio (already created)
2. `backend/app/models/escalation.py` — EscalationCallModel, EscalationGroupModel, EscalationConfigModel
3. `backend/app/schemas/__init__.py` — EscalationCallStatus, EscalationGroupStatus enums
4. `backend/app/api/incidents.py` — existing approve/reject endpoints (you will hook into these)
5. `backend/app/api/escalation.py` — call-status webhook (already created, needs retry integration)
6. `backend/app/database.py` — async_session for manual session creation

## What you are building

Phase 6: retry logic when engineers don't pick up, emergency contact escalation, and cancellation when incidents are resolved.

## Tasks

### Task 1: Write tests FIRST

Create `backend/tests/test_escalation_retrier.py`:

- `test_retry_schedules_next_attempt` — attempt 1 of 5 → schedules attempt 2
- `test_max_retries_triggers_emergency` — attempt 5 of 5 → calls emergency contact, marks groups "escalated"
- `test_all_incidents_resolved_cancels_retry` — all incidents in group approved → no more retries
- `test_partial_resolution_continues_retry` — 1 of 2 incidents resolved → retries continue
- `test_emergency_called_once_only` — emergency contact gets exactly 1 call attempt
- `test_cancel_retries_on_approve` — approving an incident cancels pending retries for its groups
- `test_cancel_retries_only_when_all_resolved` — approving 1 of 2 incidents in a group → retries NOT cancelled

Run tests to confirm FAIL (RED).

### Task 2: Implement the retrier

Create `backend/app/services/escalation_retrier.py`:

**`async schedule_retry(engineer_id, group_ids, attempt, config, scheduler=None)`**
- If `attempt >= config.max_retries` → call `emergency_escalation()` instead
- If scheduler is provided → add APScheduler one-off job:
  ```python
  scheduler.add_job(retry_call, trigger="date",
                    run_date=datetime.now(timezone.utc) + timedelta(minutes=config.retry_interval_min),
                    args=[engineer_id, group_ids, attempt + 1],
                    id=f"retry_{engineer_id}_{attempt + 1}")
  ```
- If no scheduler (testing) → store retry intent in DB or return the job spec
- Return the scheduled attempt number

**`async retry_call(engineer_id, group_ids, attempt)`**
- Create DB session manually: `async with async_session() as db:`
- Load engineer, load groups
- Check: are ALL incidents in these groups resolved? → cancel, mark "resolved", return
- Check: are there newer groups pending for this engineer? → merge group_ids
- Load config
- Call `make_call()` from notifier
- Create EscalationCallModel record (attempt_number=attempt)
- Return call result

**`async emergency_escalation(engineer, groups, config, db)`**
- ONE call to `engineer["emergency_contact"]`
- Different message: "We were unable to reach {name}. There is a {severity} {category} issue affecting {device_count} devices. Details sent to their email."
- Create EscalationCallModel with `call_type="emergency"`, `attempt_number=0`
- Mark ALL groups as "escalated" regardless of whether emergency contact picked up
- Return call result

**`async cancel_retries_for_incident(incident_id, db, scheduler=None)`**
- Query escalation_groups where incident_id is in incident_ids (use ARRAY contains or iterate)
- For each group:
  - Load all incidents in the group
  - If ALL are resolved (approved/rejected) → mark group "resolved", cancel APScheduler job if scheduler provided
  - If some still active → do nothing (retries continue)
- Handle gracefully if escalation tables don't exist (try/except around the query)

### Task 3: Integrate retry into call-status webhook

Update `backend/app/api/escalation.py` call-status webhook:

When status is "no-answer", "busy", or "failed":
```python
from app.services.escalation_retrier import schedule_retry
# ... after updating call status ...
await schedule_retry(call.engineer_id, [call.group_id], call.attempt_number, config)
```

### Task 4: Hook into approve/reject endpoints

Update `backend/app/api/incidents.py`:

In the existing `_transition_status()` or the approve/reject handler functions, after the status change and commit:

```python
from app.services.escalation_retrier import cancel_retries_for_incident

# After incident status is updated:
try:
    await cancel_retries_for_incident(incident_id, db)
except Exception:
    pass  # escalation tables may not exist yet
```

This must be a soft integration — if escalation isn't set up, it silently does nothing.

### Task 5: Run tests to confirm GREEN

```bash
cd backend && .venv/Scripts/python -m pytest tests/test_escalation_retrier.py -v
.venv/Scripts/python -m pytest -q  # full suite — existing tests must still pass
```

## Rules

- Emergency contact gets ONE call attempt — no retries on the emergency call
- After emergency call (picked up or not) → mark groups "escalated" → done
- Shift ending does NOT transfer retries to another engineer — keep calling the originally assigned one
- The approve/reject hook must be wrapped in try/except — NEVER break existing incident flow
- Do NOT implement the window orchestration — that's Prompt 07
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
