# Arnav — Feature A Backend: Topology & Alarm Ingestion

> **Read `00-shared-backend.md` first.** Follow TDD strictly.
> This is the foundation — Features B, C, D all depend on your work.

## What you build

The entire foundation layer: topology graph, alarm ingestion, storm
detection, WebSocket streaming, dashboard metrics, plus the shared
project scaffolding (Docker, database, FastAPI shell, CI).

## Files to create

```
backend/
  app/
    __init__.py
    main.py                      ← FastAPI app with CORS
    config.py                    ← Settings from env
    database.py                  ← DB engine + session
    models/
      __init__.py
      topology.py                ← Device, Link ORM models
      alarm.py                   ← Alarm, AlarmStorm ORM models
    schemas/
      __init__.py                ← Shared enums (DeviceType, AlarmSeverity, etc.)
      topology.py                ← Device, Link, Topology Pydantic schemas
      alarm.py                   ← Alarm, AlarmStorm, DashboardMetrics schemas
    api/
      __init__.py
      router.py                  ← Master API router
      topology.py                ← Topology endpoints
      alarms.py                  ← Alarm endpoints
      ws.py                      ← WebSocket endpoints
      metrics.py                 ← Dashboard metrics endpoint
    services/
      __init__.py
      topology_generator.py      ← Synthetic topology builder
      alarm_processor.py         ← Dedup, flapping, storm detection
  migrations/
    versions/                    ← Alembic migration for devices, links, alarms, alarm_storms
  tests/
    __init__.py
    conftest.py                  ← Shared test fixtures
    test_topology_generator.py
    test_alarm_processor.py
    test_api_topology.py
    test_api_alarms.py
  pyproject.toml
  Dockerfile
  alembic.ini
docker/
  docker-compose.yml
.env.example
.gitignore
```

## Service: topology_generator.py

Generates a synthetic telecom network topology using NetworkX.

```python
def generate_topology(
    num_core_routers: int = 4,
    num_aggregation_switches: int = 8,
    num_access_switches: int = 16,
    num_servers_per_switch: int = 2,
    num_olts: int = 4,
    add_redundant_paths: bool = True,
    add_shared_risk_groups: bool = True,
) -> nx.Graph:
    """
    Generate a realistic telecom topology.

    Structure:
    - Core routers in a ring (redundant backbone)
    - Aggregation switches connected to 1-2 core routers
    - Access switches connected to 1 aggregation switch
    - Servers hanging off access switches
    - OLTs connected to aggregation layer
    - Optional: shared power feeds, shared duct groups

    Returns a NetworkX graph where:
    - Nodes have attributes: id, name, type (DeviceType), status, x, y
    - Edges have attributes: id, source_id, target_id, type (LinkType), status
    """
```

**Device naming convention:**
- Core routers: `CR-01`, `CR-02`, ...
- Aggregation switches: `AGG-01`, `AGG-02`, ...
- Access switches: `ACC-01`, `ACC-02`, ...
- Servers: `SRV-01`, `SRV-02`, ...
- OLTs: `OLT-01`, `OLT-02`, ...
- Power feeds: `PWR-01`, `PWR-02`, ...

**Graph storage:** Persist the topology to the database (devices + links
tables) on generation. Also keep the NetworkX graph in memory for fast
access by the RCA engine (Feature B).

```python
def topology_to_schema(graph: nx.Graph) -> Topology:
    """Convert NetworkX graph to Pydantic Topology schema."""

def schema_to_topology(topology: Topology) -> nx.Graph:
    """Convert Pydantic Topology schema to NetworkX graph."""
```

These two conversion functions are critical — Sarvesh's RCA engine will
use `schema_to_topology()` to get a NetworkX graph for analysis.

## Service: alarm_processor.py

```python
class AlarmProcessor:
    def __init__(self):
        self.recent_alarms: dict[str, list[Alarm]] = {}  # dedup window
        self.flap_tracker: dict[str, list[datetime]] = {}  # flap detection
        self.ws_connections: list[WebSocket] = []

    async def process_alarm(self, alarm: AlarmCreate, db: AsyncSession) -> Alarm | None:
        """
        Process an incoming alarm:
        1. Dedup: if same (device_id, alarm_type) within 60s, skip
        2. Flap check: if >3 clear/raise in 5 min, suppress
        3. Save to DB
        4. Check storm conditions
        5. Broadcast via WebSocket
        Returns the alarm if accepted, None if deduped/suppressed.
        """

    async def detect_storm(self, db: AsyncSession) -> AlarmStorm | None:
        """
        Check if current alarms form a storm:
        - >5 alarms in 60 seconds
        - touching >3 distinct devices
        If so, create an AlarmStorm record and broadcast.
        """

    async def broadcast_alarm(self, alarm: Alarm):
        """Send alarm to all connected WebSocket clients."""

    async def broadcast_storm(self, storm: AlarmStorm):
        """Send storm detection to all connected WebSocket clients."""
```

## API endpoints

### Topology

```python
# api/topology.py

@router.get("/", response_model=Topology)
async def get_topology(db: AsyncSession = Depends(get_db)):
    """Return the full network topology."""

@router.get("/devices/{device_id}", response_model=Device)
async def get_device(device_id: str, db: AsyncSession = Depends(get_db)):
    """Return a single device. 404 if not found."""

@router.get("/subgraph", response_model=Topology)
async def get_subgraph(
    center: str,
    hops: int = 2,
    db: AsyncSession = Depends(get_db),
):
    """Return the subgraph within N hops of the center device."""

@router.post("/generate", response_model=Topology)
async def generate_topology(db: AsyncSession = Depends(get_db)):
    """Generate a new synthetic topology and persist it."""
```

### Alarms

```python
# api/alarms.py

@router.post("/", response_model=Alarm, status_code=201)
async def create_alarm(alarm: AlarmCreate, db: AsyncSession = Depends(get_db)):
    """Ingest a new alarm. Returns 200 with existing if deduped."""

@router.get("/", response_model=list[Alarm])
async def list_alarms(
    severity: AlarmSeverity | None = None,
    device_id: str | None = None,
    cleared: bool | None = None,
    db: AsyncSession = Depends(get_db),
):
    """List alarms with optional filters."""

@router.post("/{alarm_id}/clear", response_model=Alarm)
async def clear_alarm(alarm_id: str, db: AsyncSession = Depends(get_db)):
    """Mark an alarm as cleared."""

@router.get("/storms", response_model=list[AlarmStorm])
async def list_storms(db: AsyncSession = Depends(get_db)):
    """List all alarm storms."""

@router.get("/storms/{storm_id}", response_model=AlarmStorm)
async def get_storm(storm_id: str, db: AsyncSession = Depends(get_db)):
    """Get a single storm. 404 if not found."""
```

### WebSocket

```python
# api/ws.py

@router.websocket("/alarms")
async def ws_alarms(websocket: WebSocket):
    """
    Stream alarm events to the client.
    Messages:
      {"type": "new_alarm", "data": <Alarm>}
      {"type": "alarm_cleared", "data": {"alarm_id": "..."}}
      {"type": "storm_detected", "data": <AlarmStorm>}
    """

@router.websocket("/metrics")
async def ws_metrics(websocket: WebSocket):
    """
    Stream dashboard metrics every 5 seconds.
    Messages:
      {"type": "metrics_update", "data": <DashboardMetrics>}
    """
```

### Metrics

```python
# api/metrics.py

@router.get("/dashboard", response_model=DashboardMetrics)
async def get_dashboard_metrics(db: AsyncSession = Depends(get_db)):
    """
    Aggregate metrics:
    - active_storms: count of storms with no end_time
    - total_alarms: count of alarms where cleared=false
    - affected_devices: count of distinct device_ids in active alarms
    - alarm_rate: alarms per minute in last 5 min
    - alarm_rate_history: [{timestamp, rate}] for last 60 min, 1-min buckets
    - mean_duration_seconds: avg time since each active storm started
    """
```

## TDD — Tests to write FIRST

### test_topology_generator.py

```python
class TestTopologyGenerator:
    def test_generates_connected_graph(self):
        """Graph should be connected (every device reachable)."""

    def test_correct_device_counts(self):
        """Node count matches sum of all device type counts."""

    def test_core_routers_form_ring(self):
        """Core routers should each have degree >= 2 (ring topology)."""

    def test_device_attributes(self):
        """Every node has id, name, type, status attributes."""

    def test_link_attributes(self):
        """Every edge has id, source_id, target_id, type, status."""

    def test_redundant_paths(self):
        """With redundancy enabled, removing one core router leaves graph connected."""

    def test_shared_risk_groups(self):
        """Shared risk nodes (power feeds) exist and connect to multiple devices."""

    def test_topology_to_schema_roundtrip(self):
        """topology_to_schema → schema_to_topology preserves graph structure."""
```

### test_alarm_processor.py

```python
class TestAlarmDedup:
    async def test_first_alarm_accepted(self):
        """First alarm for a device+type is accepted."""

    async def test_duplicate_within_window_rejected(self):
        """Same device+type within 60s returns None (deduped)."""

    async def test_duplicate_after_window_accepted(self):
        """Same device+type after 60s is accepted as new."""

    async def test_different_type_accepted(self):
        """Same device but different alarm_type is not deduped."""

class TestFlappingSuppression:
    async def test_normal_clear_raise_allowed(self):
        """1-2 clear/raise cycles within 5 min are allowed."""

    async def test_flapping_suppressed(self):
        """4+ clear/raise cycles within 5 min triggers suppression."""

class TestStormDetection:
    async def test_no_storm_below_threshold(self):
        """4 alarms touching 2 devices does not trigger storm."""

    async def test_storm_detected_above_threshold(self):
        """6 alarms touching 4 devices in 60s triggers storm."""

    async def test_storm_has_correct_alarm_ids(self):
        """Storm includes all contributing alarm IDs."""
```

### test_api_topology.py

```python
class TestTopologyAPI:
    async def test_get_topology(self, client):
        """GET /api/topology returns Topology with devices and links."""

    async def test_get_device(self, client):
        """GET /api/topology/devices/{id} returns single Device."""

    async def test_get_device_not_found(self, client):
        """GET /api/topology/devices/nonexistent returns 404."""

    async def test_get_subgraph(self, client):
        """GET /api/topology/subgraph returns smaller topology around center."""

    async def test_generate_topology(self, client):
        """POST /api/topology/generate creates and returns topology."""
```

### test_api_alarms.py

```python
class TestAlarmsAPI:
    async def test_create_alarm(self, client):
        """POST /api/alarms creates alarm and returns 201."""

    async def test_create_alarm_dedup(self, client):
        """POST /api/alarms with duplicate returns 200."""

    async def test_list_alarms(self, client):
        """GET /api/alarms returns list of alarms."""

    async def test_filter_by_severity(self, client):
        """GET /api/alarms?severity=critical returns only critical."""

    async def test_clear_alarm(self, client):
        """POST /api/alarms/{id}/clear sets cleared=true."""

    async def test_list_storms(self, client):
        """GET /api/alarms/storms returns storm list."""

    async def test_get_storm_not_found(self, client):
        """GET /api/alarms/storms/nonexistent returns 404."""

    async def test_dashboard_metrics(self, client):
        """GET /api/metrics/dashboard returns correct aggregations."""
```

## Postman testing checklist

After all tests pass, tell the developer to verify in Postman:

```
1. POST http://localhost:8000/api/topology/generate
   Expected: 200, Topology with ~34 devices and links

2. GET http://localhost:8000/api/topology
   Expected: 200, full Topology

3. GET http://localhost:8000/api/topology/devices/CR-01
   Expected: 200, Device with type="router"

4. GET http://localhost:8000/api/topology/subgraph?center=CR-01&hops=2
   Expected: 200, smaller Topology around CR-01

5. POST http://localhost:8000/api/alarms
   Body: {"device_id": "CR-01", "alarm_type": "link_down", "severity": "critical", "description": "Link failure on port 1"}
   Expected: 201, Alarm object

6. POST http://localhost:8000/api/alarms (same body again within 60s)
   Expected: 200, same alarm (deduped)

7. GET http://localhost:8000/api/alarms
   Expected: 200, list with the alarm

8. GET http://localhost:8000/api/alarms?severity=critical
   Expected: 200, filtered list

9. POST http://localhost:8000/api/alarms/{alarm_id}/clear
   Expected: 200, Alarm with cleared=true

10. GET http://localhost:8000/api/metrics/dashboard
    Expected: 200, DashboardMetrics with correct counts

11. GET http://localhost:8000/api/health
    Expected: 200, {"status": "ok"}
```

## What Sarvesh needs from you

When you finish, Sarvesh's Claude Code needs:
- `/api/topology` returning a full `Topology`
- `/api/topology/subgraph` for incident views
- `/api/alarms` and `/api/alarms/storms` working
- `topology_generator.schema_to_topology()` function to convert API data to NetworkX
- `AlarmProcessor` instance accessible for storm detection
- Database with `devices`, `links`, `alarms`, `alarm_storms` tables populated
