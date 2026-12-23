# Feature E — Prompt 03: Grouping Algorithm

You are working inside the folder: NOC_Incident_Commander/

## Step 0 — Read the full spec FIRST

Read the ENTIRE file `feature-e-escalation-plan.md` in the project root. This is the binding spec. Pay special attention to:
- "Grouping algorithm" section
- "Before grouping: cooldown check" section
- "Before grouping: filter resolved" section
- "Grouping edge cases" table
- Cases 1 through 9 in "All edge cases with examples"

Then read these files:
1. `backend/app/models/escalation.py` — EscalationGroupModel (already created)
2. `backend/app/models/incident.py` — IncidentModel, CandidateModel
3. `backend/app/models/alarm.py` — AlarmStormModel (has device_ids as ARRAY)
4. `backend/app/schemas/__init__.py` — DeviceType, ExpertiseCategory enums
5. `backend/app/services/rca_engine.py` — how RCA candidates work

## What you are building

Phase 3: the incident grouping algorithm. This is PURE LOGIC — no database access, no async, no FastAPI. It takes pre-loaded data as function arguments and returns results.

## Tasks

### Task 1: Write tests FIRST

Create `backend/tests/test_escalation_grouper.py`. Build a small test topology graph for all tests:

```python
import networkx as nx

def make_test_graph():
    """Small topology: CR-01 -- AGG-01 -- ACC-01 -- SRV-01
                       CR-02 -- AGG-02 -- ACC-02 -- SRV-02
                       FW-01 -- AGG-03 -- ACC-03 -- SRV-03
    CR-01 and CR-02 are connected. FW-01 is isolated from CR-*.
    """
    g = nx.Graph()
    # Add nodes with type attribute
    for nid, ntype in [("CR-01","router"),("CR-02","router"),
                       ("AGG-01","switch"),("AGG-02","switch"),("AGG-03","switch"),
                       ("ACC-01","switch"),("ACC-02","switch"),("ACC-03","switch"),
                       ("SRV-01","server"),("SRV-02","server"),("SRV-03","server"),
                       ("FW-01","firewall")]:
        g.add_node(nid, type=ntype)
    for s, t in [("CR-01","CR-02"),("CR-01","AGG-01"),("CR-02","AGG-02"),
                 ("AGG-01","ACC-01"),("AGG-02","ACC-02"),
                 ("ACC-01","SRV-01"),("ACC-02","SRV-02"),
                 ("FW-01","AGG-03"),("AGG-03","ACC-03"),("ACC-03","SRV-03")]:
        g.add_edge(s, t)
    return g
```

Test cases (use simple dicts/dataclasses to represent incidents, storms, candidates):

- `test_single_incident_one_group` — 1 incident → returns 1 group
- `test_two_unrelated_incidents_two_groups` — INC-001 (CR-01 side) and INC-002 (FW-01 side), no shared devices, different RCA, not neighbors → 2 groups
- `test_shared_device_merges` — INC-001 devices=[CR-01, AGG-01, ACC-01] and INC-002 devices=[ACC-01, SRV-01] → share ACC-01 → 1 group
- `test_same_rca_merges` — INC-001 RCA=CR-01 and INC-002 RCA=CR-01 → 1 group
- `test_neighbor_rca_merges` — INC-001 RCA=CR-01 and INC-002 RCA=CR-02 (they're connected) → 1 group
- `test_three_incidents_transitive_merge` — A shares device with B, B shares RCA with C → all three in 1 group via Union-Find
- `test_group_category_from_root_cause` — root cause is a router → category = "routing"
- `test_group_severity_is_highest` — mixed severities → group gets the highest
- `test_group_root_cause_highest_confidence` — multiple RCA candidates → group gets the one with highest confidence
- `test_cooldown_adds_to_existing_group` — new incident matches active group by shared device → added, not new group
- `test_cooldown_no_match_remains` — new incident doesn't match any active group → goes to grouping
- `test_filter_resolved_skips_approved` — approved incident filtered out
- `test_filter_resolved_keeps_investigating` — investigating incident kept
- `test_no_rca_groups_by_devices_only` — incident with no RCA candidate → grouped by shared devices only

Run tests to confirm they FAIL (RED).

### Task 2: Implement the grouper

Create `backend/app/services/escalation_grouper.py`:

**Union-Find class:**
```python
class UnionFind:
    def __init__(self): ...
    def find(self, x): ...    # with path compression
    def union(self, x, y): ... # by rank
    def groups(self) -> dict[root, list[members]]: ...
```

**Core functions:**

`filter_resolved(incidents) -> list`:
- Remove incidents with status in ("approved", "rejected")

`cooldown_check(new_incidents, active_groups, storm_map, candidate_map) -> tuple[added_to_existing, remaining]`:
- For each new incident, check against each active group:
  - Shared devices? (incident's storm device_ids ∩ group's device_ids)
  - Same RCA candidate? (incident's top candidate device_id == group's root_cause_id)
- If match → add incident_id to group's incident_ids, update group's device_ids
- Return (list of incidents added to existing groups, list of remaining)

`group_incidents(incidents, storm_map, candidate_map, topology_graph) -> list[dict]`:
- Build Union-Find
- For every pair of incidents, check 3 merge conditions:
  1. Shared devices (storm device_ids intersection)
  2. Same RCA candidate device_id
  3. RCA candidates are direct neighbors in topology_graph
- Merge matching pairs
- For each resulting group, compute: incident_ids, device_ids (union of all), root_cause_id (highest confidence), root_cause_type, category (via DEVICE_TYPE_TO_EXPERTISE), severity (highest)
- Return list of group dicts

**Data format expected:**
- `incidents`: list of dicts with `id`, `status`, `storm_id`
- `storm_map`: dict mapping storm_id → dict with `device_ids` (list[str])
- `candidate_map`: dict mapping incident_id → dict with `device_id`, `device_type`, `confidence`
- `topology_graph`: networkx.Graph
- `active_groups`: list of dicts with `id`, `incident_ids`, `device_ids`, `root_cause_id`

### Task 3: Run tests to confirm GREEN

```bash
cd backend && .venv/Scripts/python -m pytest tests/test_escalation_grouper.py -v
```

Then full suite:
```bash
.venv/Scripts/python -m pytest -q
```

## Rules

- This module is PURE LOGIC — NO database access, NO async, NO FastAPI imports
- Takes pre-loaded data as plain dicts/lists — the caller handles DB queries
- Do NOT implement assignment, notification, or the window process
- Do NOT make git commits — the developer handles all git operations
- Every new Python file MUST start with 2-line ABOUTME comments
- The DEVICE_TYPE_TO_EXPERTISE mapping goes in this file (it's needed for category computation)
