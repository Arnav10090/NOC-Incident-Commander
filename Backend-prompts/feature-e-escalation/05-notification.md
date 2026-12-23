# Feature E — Prompt 05: Email + Voice Call Notification

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec. Pay special attention to:
- "Notification service" section (email + voice call details)
- "One call per engineer, not per group" section
- Cases 10, 24, 25 in "All edge cases with examples"
- "Demo mode" section
- "New dependencies" section (twilio, elevenlabs)

Then read these files:
1. `backend/app/config.py` — settings for twilio, elevenlabs, sendgrid (already added)
2. `backend/app/models/escalation.py` — EscalationCallModel, EscalationGroupModel
3. `backend/app/schemas/escalation.py` — EscalationCall schema
4. `backend/app/api/escalation.py` — existing CRUD endpoints (add webhook here)
5. `backend/app/database.py` — get_db, async_session

## What you are building

Phase 5: email rendering + sending, voice TTS generation, Twilio call initiation, and the call-status webhook. With SIMULATION MODE as the default when API keys are empty.

## Prerequisite: Install dependencies

The developer needs to install the new packages. Tell them to run:
```bash
cd backend && pip install twilio elevenlabs apscheduler
```

Or add to pyproject.toml under `[project.optional-dependencies]`:
```toml
escalation = [
    "twilio>=9.0",
    "elevenlabs>=1.0",
    "apscheduler>=3.10",
]
```

## Tasks

### Task 1: Create email template

Create `backend/app/templates/escalation_email.html` (Jinja2):

A professional dark-themed HTML email. Variables available:
- `engineer_name`: str
- `groups`: list of dicts, each with: `severity`, `category`, `root_cause_id`, `root_cause_confidence`, `device_count`, `incident_count`, `incidents` (list of dicts with id, devices, alarm_type), `recommended_actions` (list of str, may be empty), `dashboard_url`
- `timestamp`: str (ISO format)

The email should have:
- Header with "NOC Incident Commander" branding
- Per-group sections with severity badge (color-coded), root cause info, affected device count, incident table, recommended actions (if available), dashboard link
- Footer with timestamp and "This is an automated notification"
- Must render correctly in Gmail and Outlook (use inline styles, table-based layout)

### Task 2: Create notification service

Create `backend/app/services/escalation_notifier.py`:

**`async send_email(engineer: dict, groups: list[dict], config) -> bool`**
- Load and render the Jinja2 template with group data
- If `config.sendgrid_api_key` is empty → log the rendered HTML to stdout, return True (simulation)
- Otherwise POST to `https://api.sendgrid.com/v3/mail/send` via httpx
- Return True on success, False on failure
- Never raise — catch all exceptions, log them, return False

**`generate_call_script(engineer_name: str, groups: list[dict]) -> str`**
- Build voice message text:
  ```
  Hello, this is NOC Incident Commander.
  You have {N} incident group(s) assigned to you.
  Group 1 is a {severity} {category} issue affecting {device_count} devices.
  [Group 2 is a ...]
  Details have been sent to your email. Thank you.
  ```
- Return the text string

**`async generate_tts_audio(text: str, config) -> bytes | None`**
- If `config.elevenlabs_api_key` is empty → return None (simulation)
- Call ElevenLabs TTS API via httpx POST to `https://api.elevenlabs.io/v1/text-to-speech/{voice_id}`
- Return audio bytes on success, None on failure
- Never raise

**`async make_call(phone: str, tts_text: str, config, callback_url: str) -> str | None`**
- If `config.twilio_account_sid` is empty → log "SIMULATED call to {phone}", return f"sim_{uuid4().hex[:8]}" (simulation)
- Use Twilio REST API to initiate call with TwiML that plays TTS
- Register `callback_url` for status updates
- Return `call_sid` on success, None on failure
- Never raise

**`async notify_engineer(engineer: dict, groups: list[dict], config, db) -> dict`**
- Orchestrate: send_email + generate_call_script + make_call
- Create EscalationCallModel record in DB (attempt_number=1, call_type="primary")
- Return `{"email_sent": bool, "call_sid": str|None, "call_id": str}`

### Task 3: Add call-status webhook

Add to `backend/app/api/escalation.py`:

**`POST /call-status`** (called by Twilio, receives form data):
- Extract `CallSid` and `CallStatus` from form body
- Find EscalationCallModel by twilio_call_sid
- Update status: map Twilio status ("completed", "no-answer", "busy", "failed") to EscalationCallStatus
- Update completed_at timestamp
- If "completed" → find associated groups, mark as "notified"
- If "no-answer"/"busy"/"failed" → just update status (retry integration comes in Prompt 06)
- Return 200 (Twilio expects 200)

### Task 4: Write tests

Create `backend/tests/test_escalation_notifier.py`:

- `test_email_renders_with_groups` — render template with sample data, check it contains group info
- `test_call_script_includes_all_groups` — 3 groups → script mentions all 3
- `test_simulation_mode_no_crash` — empty API keys → functions return successfully without calling external services
- `test_notify_engineer_creates_call_record` — after notify, EscalationCallModel exists in DB
- `test_webhook_updates_call_status` — POST /call-status with CallSid → status updated

### Task 5: Verify

```bash
cd backend && .venv/Scripts/python -m pytest tests/test_escalation_notifier.py -v
.venv/Scripts/python -m pytest -q  # full suite
```

## Rules

- SIMULATION MODE is the DEFAULT when API keys are empty — NEVER crash, NEVER raise on missing keys
- One email + one call PER ENGINEER, not per group
- External API calls must be wrapped in try/except — log errors, return None/False
- Do NOT implement retry logic — that's Prompt 06
- Do NOT implement the window orchestration — that's Prompt 07
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
