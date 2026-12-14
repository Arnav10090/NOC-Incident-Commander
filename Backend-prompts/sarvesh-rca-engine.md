# Sarvesh — Feature B Backend: Root-Cause Analysis Engine

> **Read `00-shared-backend.md` first.** Follow TDD strictly.
> Read the Build Status in CONTEXT.md — Feature A must be COMPLETE
> before you integrate. Read Arnav's deviation notes.

## What you build

The core root-cause analysis engine: 6-signal scoring, BFS reachability
simulation, greedy set cover for multi-fault, confidence calibration,
incident lifecycle management, and all incident API endpoints.

## Files to create

```
backend/
  app/
    models/
      incident.py                ← Incident, Candidate, TimelineEvent ORM models
    schemas/
      incident.py                ← Pydantic schemas (from CONTEXT.md contracts)
    api/
      incidents.py               ← Incident CRUD + approve/reject/escalate endpoints
    services/
      rca_engine.py              ← Main engine: analyze_storm()
      rca_signals.py             ← Individual signal computation functions
      set_cover.py               ← Greedy set cover for multi-fault
      confidence.py              ← Confidence scoring + calibration
  migrations/
    versions/
      002_incidents.py           ← Migration for incidents, candidates, timeline_events
  tests/
    test_rca_signals.py
    test_rca_engine.py
    test_set_cover.py
    test_confidence.py
    test_api_incidents.py
```

Also update (append only):
- `app/api/router.py` — add incidents router
- `frontend/src/lib/api.ts` — add incidentsApi
- `frontend/src/types/incident.ts` — create type file

## The 6-signal scoring algorithm

### Signal functions (rca_signals.py)

Each signal takes a candidate device and context, returns a float 0–1.

```python
def coverage(
    candidate_id: str,
    alarming_device_ids: set[str],
    graph: nx.Graph,
) -> float:
    """
    Fraction of alarming devices reachable downstream from candidate.
    Simulate: remove candidate from graph. Which alarming devices
    lose all paths to any upstream core router?
    coverage = reachable_alarming / total_alarming
    """

def precision(
    candidate_id: str,
    alarming_device_ids: set[str],
    graph: nx.Graph,
) -> float:
    """
    1 - (false_positives / total_reachable)
    false_positives = devices downstream of candidate that are healthy
    (reachable but not alarming).
    precision = 1 - (reachable_healthy / total_downstream)
    High precision means the candidate's failure zone closely matches
    the actual alarm zone.
    """

def time_first(
    candidate_id: str,
    alarms: list[Alarm],
) -> float:
    """
    1.0 if the candidate's alarm is the earliest in the storm.
    Decays by seconds: score = max(0, 1 - (delay_seconds / 60))
    If candidate has no alarm (silent failure), return 0.0.
    """

def silence(
    candidate_id: str,
    alarming_device_ids: set[str],
    graph: nx.Graph,
) -> float:
    """
    1.0 if candidate has NO alarm but is a neighbor of alarming devices
    (silent failure — device stopped communicating).
    0.0 if candidate has an alarm or is not adjacent to alarm zone.
    """

def direct_evidence(
    candidate_id: str,
    alarms: list[Alarm],
) -> float:
    """
    1.0 if the candidate's own alarm directly indicates fault.
    Alarm types that count as direct evidence:
      "link_down", "port_down", "device_unreachable", "power_failure",
      "hardware_fault", "interface_down"
    0.0 if candidate's alarm is indirect (e.g., "high_latency", "packet_loss")
    or candidate has no alarm.
    """

def change_correlation(
    candidate_id: str,
    recent_changes: list[dict],  # [{device_id, change_type, timestamp}]
) -> float:
    """
    1.0 if a configuration or firmware change happened on this device
    within the last 60 minutes before the storm.
    0.0 if no recent change.
    """
```

### Main engine (rca_engine.py)

```python
SIGNAL_WEIGHTS = {
    "coverage": 0.30,
    "precision": 0.15,
    "time_first": 0.15,
    "silence": 0.10,
    "direct_evidence": 0.20,
    "change_correlation": 0.10,
}

def generate_candidates(
    graph: nx.Graph,
    alarming_device_ids: set[str],
) -> list[str]:
    """
    Generate candidate root causes:
    1. All alarming devices
    2. All upstream neighbors of alarming devices (1 hop)
    3. Silent devices: neighbors of alarming devices with no alarm
    Returns list of candidate device IDs.
    """

def score_candidate(
    candidate_id: str,
    graph: nx.Graph,
    alarms: list[Alarm],
    alarming_device_ids: set[str],
    maintenance_devices: list[str],
    recent_changes: list[dict],
) -> Candidate:
    """
    Compute all 6 signals for one candidate.
    Composite score = weighted sum.
    Returns Candidate with rank=0 (caller sets final rank).
    """

def filter_maintenance_decoys(
    candidates: list[Candidate],
    graph: nx.Graph,
    alarming_device_ids: set[str],
    maintenance_devices: list[str],
) -> list[Candidate]:
    """
    Remove candidates that are in maintenance AND have no dependency
    path to any alarming device (decoy maintenance — coincidence,
    not cause).
    """

def analyze_storm(
    topology: nx.Graph,
    alarms: list[Alarm],
    maintenance_devices: list[str] = [],
    recent_changes: list[dict] = [],
) -> list[Candidate]:
    """
    Full root-cause analysis pipeline:
    1. Identify alarming device IDs from alarms
    2. Generate candidates
    3. Score each candidate
    4. Filter maintenance decoys
    5. Sort by score descending
    6. Assign ranks (1, 2, 3, ...)
    7. Set confidence on top candidate

    Returns candidates sorted by score (highest first).
    If top confidence < 0.70, caller should escalate.
    """
```

### Multi-fault: greedy set cover (set_cover.py)

```python
def greedy_set_cover(
    candidates: list[Candidate],
    alarming_device_ids: set[str],
    graph: nx.Graph,
    coverage_threshold: float = 0.95,
    min_coverage_gain: float = 0.05,
) -> list[Candidate]:
    """
    For multi-fault scenarios: iteratively pick the candidate that
    explains the most unexplained alarms.

    1. Start with the top candidate
    2. Mark its covered alarms as explained
    3. Pick the next candidate that explains the most remaining alarms
    4. Stop when coverage >= threshold or no candidate adds >= min_gain
    5. Return the selected set

    Use this when the top candidate's coverage is < 0.80 — likely
    means multiple faults are active.
    """
```

### Confidence (confidence.py)

```python
def raw_confidence(top_score: float, second_score: float) -> float:
    """
    Confidence based on score gap between #1 and #2 candidate.
    confidence = top_score * (1 + gap) where gap = top - second
    Clamped to [0, 1].
    """

def calibrate(raw: float) -> float:
    """
    Apply isotonic regression calibration.
    For now (before calibration data exists): return raw value.
    Later Aditya's evaluation will provide calibration data.
    """
```

## Incident lifecycle

```
                    ┌──────────────┐
     create ───────►│ investigating │
                    └──────┬───────┘
                           │ analysis complete
                    ┌──────▼───────────┐
                    │ awaiting_approval │
                    └──┬───────┬───┬───┘
            approve │       │   │ escalate
            ┌───────▼┐  ┌──▼──┐ ┌▼─────────┐
            │approved │  │rejected│ │escalated │
            └────────┘  └──────┘ └──────────┘
```

When an incident is created:
1. Load the storm's alarms
2. Load the topology as NetworkX graph
3. Run `analyze_storm()`
4. Save candidates
5. Create timeline events (storm_detected, analysis_started, analysis_complete)
6. Set status based on confidence:
   - confidence >= 0.70 → `awaiting_approval`
   - confidence < 0.70 → `escalated` automatically

## TDD — Tests to write FIRST

### test_rca_signals.py

```python
class TestCoverage:
    def test_full_coverage(self):
        """Candidate upstream of all alarming devices → coverage = 1.0"""

    def test_partial_coverage(self):
        """Candidate upstream of 3 of 5 alarming → coverage = 0.6"""

    def test_no_coverage(self):
        """Candidate not upstream of any alarming → coverage = 0.0"""

class TestPrecision:
    def test_all_downstream_alarming(self):
        """All downstream devices are alarming → precision = 1.0"""

    def test_mixed_downstream(self):
        """Half downstream healthy → precision = 0.5"""

class TestTimeFirst:
    def test_earliest_alarm(self):
        """Candidate has the earliest alarm → 1.0"""

    def test_delayed_alarm(self):
        """Candidate alarm 30s after first → 0.5"""

    def test_no_alarm(self):
        """Candidate has no alarm → 0.0"""

class TestSilence:
    def test_silent_neighbor(self):
        """Candidate has no alarm, neighbors are alarming → 1.0"""

    def test_has_alarm(self):
        """Candidate has an alarm → 0.0"""

class TestDirectEvidence:
    def test_link_down(self):
        """Candidate has link_down alarm → 1.0"""

    def test_indirect_alarm(self):
        """Candidate has high_latency alarm → 0.0"""

class TestChangeCorrelation:
    def test_recent_change(self):
        """Config push 30 min ago → 1.0"""

    def test_no_change(self):
        """No recent changes → 0.0"""
```

### test_rca_engine.py

Build test topologies with known answers:

```python
class TestAnalyzeStorm:
    def test_single_fault_core_router(self):
        """
        Topology: CR-01 → AGG-01 → ACC-01, ACC-02
        Fault: CR-01 down
        Alarms on: AGG-01, ACC-01, ACC-02
        Expected: CR-01 is #1 candidate with high confidence
        """

    def test_single_fault_switch(self):
        """
        Fault: AGG-01 down
        Alarms on: ACC-01, ACC-02 (downstream of AGG-01)
        Expected: AGG-01 is #1
        """

    def test_silent_failure(self):
        """
        Fault: CR-01 down silently (no alarm from CR-01)
        Alarms on downstream devices only
        Expected: CR-01 detected via silence signal
        """

    def test_link_vs_switch_disambiguation(self):
        """
        Direct evidence signal should distinguish:
        - Link failure (link_down alarm) → link endpoint
        - Switch failure (device_unreachable) → switch
        """

    def test_maintenance_decoy_filtered(self):
        """
        Device in maintenance but no dependency path to alarming
        devices → filtered out as decoy.
        """

    def test_low_confidence_escalation(self):
        """
        Ambiguous scenario where top 2 candidates score close
        → confidence < 0.70.
        """

class TestSetCover:
    def test_single_fault_one_candidate(self):
        """One fault explains >95% → returns single candidate."""

    def test_two_faults(self):
        """Two independent faults → set cover finds both."""

    def test_stops_at_threshold(self):
        """Stops when no candidate adds >= 5% coverage."""
```

### test_api_incidents.py

```python
class TestIncidentAPI:
    async def test_create_incident(self, client):
        """POST /api/incidents with storm_id → 201, Incident with candidates."""

    async def test_get_incident(self, client):
        """GET /api/incidents/{id} → 200, Incident with ranked candidates."""

    async def test_approve_incident(self, client):
        """POST /api/incidents/{id}/approve → status = approved."""

    async def test_reject_incident(self, client):
        """POST /api/incidents/{id}/reject → status = rejected."""

    async def test_escalate_incident(self, client):
        """POST /api/incidents/{id}/escalate → status = escalated."""

    async def test_timeline(self, client):
        """GET /api/incidents/{id}/timeline → list of events in order."""

    async def test_cannot_approve_already_approved(self, client):
        """POST /api/incidents/{id}/approve on approved incident → 400."""

    async def test_auto_escalate_low_confidence(self, client):
        """Creating incident with ambiguous storm → auto-escalated."""
```

## Postman testing checklist

```
1. POST http://localhost:8000/api/topology/generate
   (ensure topology exists first)

2. Inject alarms to create a storm:
   POST http://localhost:8000/api/alarms
   Body: {"device_id": "ACC-01", "alarm_type": "link_down", "severity": "critical"}
   (repeat for ACC-02, ACC-03, AGG-01, etc. — enough to trigger storm)

3. GET http://localhost:8000/api/alarms/storms
   Expected: storm detected with the injected alarms

4. POST http://localhost:8000/api/incidents
   Body: {"storm_id": "<storm_id from step 3>"}
   Expected: 201, Incident with candidates ranked by score

5. GET http://localhost:8000/api/incidents/{id}
   Expected: 200, full Incident with candidates and signal scores

6. GET http://localhost:8000/api/incidents/{id}/timeline
   Expected: 200, timeline events (storm_detected, analysis_started, analysis_complete)

7. POST http://localhost:8000/api/incidents/{id}/approve
   Expected: 200, status = "approved"

8. POST http://localhost:8000/api/incidents/{id}/approve (again)
   Expected: 400, already approved
```

## What Pradyumna and Aditya need from you

- `analyze_storm()` function with the exact signature in CONTEXT.md
- `/api/incidents/{id}` returning full Incident with Candidate list
- `/api/incidents/{id}/timeline` for timeline events
- Incident status transitions working (investigate → approve/reject/escalate)
- The copilot toggle placeholder in IncidentDetail.tsx (frontend, for later)
