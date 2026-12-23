# Feature E — Prompt 04: Assignment Algorithm

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec. Pay special attention to:
- "Assignment algorithm" section
- "Assignment edge cases" table
- Cases 17 through 22 in "All edge cases with examples"

Then read these files:
1. `backend/app/schemas/__init__.py` — DeviceType, ExpertiseCategory enums
2. `backend/app/models/escalation.py` — EngineerModel, ShiftModel
3. `backend/app/services/escalation_grouper.py` — output format from grouper (already created)

## What you are building

Phase 4: the engineer assignment algorithm. This is PURE LOGIC — no database access, no async, no FastAPI. It takes pre-loaded data as function arguments.

## Tasks

### Task 1: Write tests FIRST

Create `backend/tests/test_escalation_assigner.py`:

Build test helpers:
```python
def make_engineer(id, name, expertise, active_groups=0):
    return {"id": id, "name": name, "expertise": expertise, "phone": "+910000000000",
            "email": f"{name}@test.com", "emergency_contact": "+910000000001", "is_active": True}

def make_shift(engineer_id, day, start, end):
    return {"id": f"shift-{engineer_id}", "engineer_id": engineer_id,
            "day_of_week": day, "start_time": start, "end_time": end}

def make_group(id, device_ids, root_cause_type=None):
    return {"id": id, "device_ids": device_ids, "incident_ids": ["inc-1"],
            "root_cause_id": device_ids[0] if device_ids else None,
            "root_cause_type": root_cause_type, "severity": "critical"}
```

Test cases:

- `test_highest_intersection_wins` — Ravi [routing, switching], Amit [routing, switching, servers], group needs {routing, switching, servers} → Amit wins (3 > 2)
- `test_tie_broken_by_least_loaded` — Ravi and Amit both match 2, Ravi has 1 active group, Amit has 0 → Amit wins
- `test_nobody_matches_least_loaded_gets_it` — group needs {optical}, nobody has optical → least loaded on-shift engineer gets it
- `test_all_groups_to_one_engineer` — 3 routing groups, only Ravi has routing → Ravi gets all 3
- `test_multiple_groups_load_balances` — 3 groups, Ravi and Amit both match → first to Ravi, second to Amit (or vice versa, then load-balanced)
- `test_no_engineers_on_shift` — empty engineer list → returns empty assignment
- `test_get_on_shift_engineers` — 3 engineers, 2 have shifts covering now → returns 2
- `test_get_on_shift_filters_by_day` — shift for Monday, today is Tuesday → not on shift
- `test_device_type_to_expertise_covers_all` — every DeviceType value has a mapping

Run tests to confirm FAIL (RED).

### Task 2: Implement the assigner

Create `backend/app/services/escalation_assigner.py`:

```python
from app.schemas import DeviceType, ExpertiseCategory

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

**Functions:**

`get_on_shift_engineers(engineers, shifts, now) -> list[dict]`:
- Filter: has a shift where `day_of_week == now.weekday()` and `start_time <= now.time() < end_time`
- Return list of matching engineer dicts

`assign_groups(groups, on_shift_engineers, active_group_counts) -> dict[str, str]`:
- `active_group_counts`: dict mapping engineer_id → number of currently active groups
- For each group:
  1. Collect device types from device_ids (need node type info — accept a `device_type_map: dict[str, str]` parameter mapping device_id → device_type string)
  2. Map to ExpertiseCategory via DEVICE_TYPE_TO_EXPERTISE
  3. `skills_needed = set of categories`
  4. For each on-shift engineer: `score = len(set(engineer["expertise"]) & skills_needed)`
  5. Sort by: score DESC, then active_group_counts[engineer_id] ASC
  6. Assign to top. Increment active count.
  7. If all scores == 0 → assign to least loaded on-shift engineer
- If no engineers → return empty dict
- Return `{group_id: engineer_id}` mapping

### Task 3: Run tests to confirm GREEN

```bash
cd backend && .venv/Scripts/python -m pytest tests/test_escalation_assigner.py -v
```

Then full suite:
```bash
.venv/Scripts/python -m pytest -q
```

## Rules

- This module is PURE LOGIC — NO database access, NO async, NO FastAPI imports
- Takes pre-loaded data as plain dicts — the caller handles DB queries
- The `device_type_map` parameter provides device_id → type lookup without needing the topology graph
- Do NOT implement notification, retry, or window orchestration
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
