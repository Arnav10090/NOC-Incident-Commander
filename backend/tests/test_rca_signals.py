# ABOUTME: TDD tests for the 6 RCA signal functions.
# ABOUTME: Each test uses small hand-crafted NetworkX topologies with known expected values.

from datetime import datetime, timedelta, timezone

import networkx as nx
import pytest

from app.schemas import AlarmSeverity, DeviceType
from app.schemas.alarm import Alarm
from app.services.rca_signals import (
    change_correlation,
    coverage,
    direct_evidence,
    precision,
    silence,
    time_first,
)


# ---------------------------------------------------------------------------
# Helper: build small test topologies
# ---------------------------------------------------------------------------

def _make_graph(nodes: list[tuple[str, dict]], edges: list[tuple[str, str]]) -> nx.Graph:
    """Build a NetworkX graph from node tuples and edge tuples."""
    g = nx.Graph()
    for node_id, attrs in nodes:
        g.add_node(node_id, **attrs)
    for src, dst in edges:
        g.add_edge(src, dst)
    return g


def _alarm(device_id: str, alarm_type: str = "high_cpu",
           severity: AlarmSeverity = AlarmSeverity.MAJOR,
           timestamp: datetime | None = None) -> Alarm:
    """Create an Alarm with sensible defaults for testing."""
    return Alarm(
        id=f"alarm-{device_id}",
        device_id=device_id,
        alarm_type=alarm_type,
        severity=severity,
        timestamp=timestamp or datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
        cleared=False,
        description=f"Test alarm on {device_id}",
    )


def _router(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.ROUTER, "name": name})


def _switch(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.SWITCH, "name": name})


def _server(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.SERVER, "name": name})


# ---------------------------------------------------------------------------
# Topologies used across multiple tests
# ---------------------------------------------------------------------------

def simple_tree() -> nx.Graph:
    """
    Simple tree — no redundancy.

        CR-01
        ├── AGG-01
        │   ├── ACC-01
        │   └── ACC-02
        └── AGG-02
            ├── ACC-03
            └── ACC-04
    """
    return _make_graph(
        nodes=[
            _router("CR-01"),
            _switch("AGG-01"), _switch("AGG-02"),
            _switch("ACC-01"), _switch("ACC-02"),
            _switch("ACC-03"), _switch("ACC-04"),
        ],
        edges=[
            ("CR-01", "AGG-01"), ("CR-01", "AGG-02"),
            ("AGG-01", "ACC-01"), ("AGG-01", "ACC-02"),
            ("AGG-02", "ACC-03"), ("AGG-02", "ACC-04"),
        ],
    )


def redundant_topology() -> nx.Graph:
    """
    Two core routers with a redundant path through AGG-01.

        CR-01 ─── AGG-01 ─── ACC-01
          │      ╱            ACC-02
        CR-02 ──┘
          │
        AGG-02 ─── ACC-03
    """
    return _make_graph(
        nodes=[
            _router("CR-01"), _router("CR-02"),
            _switch("AGG-01"), _switch("AGG-02"),
            _switch("ACC-01"), _switch("ACC-02"), _switch("ACC-03"),
        ],
        edges=[
            ("CR-01", "AGG-01"), ("CR-02", "AGG-01"),
            ("AGG-01", "ACC-01"), ("AGG-01", "ACC-02"),
            ("CR-02", "AGG-02"), ("AGG-02", "ACC-03"),
        ],
    )


# ===========================================================================
# Tests: coverage
# ===========================================================================

class TestCoverage:
    def test_full_coverage(self):
        """AGG-01 is upstream of ALL alarming devices → coverage = 1.0"""
        g = simple_tree()
        alarming = {"ACC-01", "ACC-02"}
        assert coverage("AGG-01", alarming, g) == 1.0

    def test_partial_coverage(self):
        """AGG-01 is upstream of 2 out of 4 alarming → coverage = 0.5"""
        g = simple_tree()
        alarming = {"ACC-01", "ACC-02", "ACC-03", "ACC-04"}
        assert coverage("AGG-01", alarming, g) == 0.5

    def test_no_coverage(self):
        """AGG-02 is not upstream of ACC-01/ACC-02 → coverage = 0.0"""
        g = simple_tree()
        alarming = {"ACC-01", "ACC-02"}
        assert coverage("AGG-02", alarming, g) == 0.0

    def test_core_router_candidate(self):
        """CR-01 is the only core router; removing it isolates everything → 1.0"""
        g = _make_graph(
            nodes=[_router("CR-01"), _switch("AGG-01"), _switch("ACC-01")],
            edges=[("CR-01", "AGG-01"), ("AGG-01", "ACC-01")],
        )
        alarming = {"AGG-01", "ACC-01"}
        assert coverage("CR-01", alarming, g) == 1.0

    def test_redundant_path_no_isolation(self):
        """AGG-01 has two uplinks (CR-01, CR-02). Removing CR-01 doesn't isolate ACC-01/ACC-02."""
        g = redundant_topology()
        alarming = {"ACC-01", "ACC-02"}
        assert coverage("CR-01", alarming, g) == 0.0

    def test_candidate_is_alarming(self):
        """Candidate itself is alarming — it's in the blast radius → counted."""
        g = simple_tree()
        alarming = {"AGG-01", "ACC-01"}
        # Removing AGG-01: AGG-01 itself + ACC-01, ACC-02 disconnected.
        # ACC-01 is alarming and disconnected → covered.
        # AGG-01 is alarming and removed → covered.
        # ACC-02 is not alarming → doesn't count.
        # covered = {AGG-01, ACC-01} = 2, total = 2
        assert coverage("AGG-01", alarming, g) == 1.0

    def test_empty_alarming_set(self):
        """No alarms → coverage is 0.0 (avoid division by zero)."""
        g = simple_tree()
        assert coverage("AGG-01", set(), g) == 0.0


# ===========================================================================
# Tests: precision
# ===========================================================================

class TestPrecision:
    def test_all_downstream_alarming(self):
        """All downstream devices are alarming → precision = 1.0"""
        g = simple_tree()
        alarming = {"ACC-01", "ACC-02"}
        assert precision("AGG-01", alarming, g) == 1.0

    def test_mixed_downstream(self):
        """1 of 2 downstream healthy → precision = 0.5"""
        g = simple_tree()
        alarming = {"ACC-01"}  # ACC-02 is healthy but downstream
        assert precision("AGG-01", alarming, g) == 0.5

    def test_no_downstream_alarming(self):
        """All downstream healthy → precision = 0.0"""
        g = simple_tree()
        alarming = {"ACC-03"}  # Only ACC-03 is alarming, under AGG-02
        assert precision("AGG-01", alarming, g) == 0.0

    def test_leaf_node_no_downstream(self):
        """Leaf node has no downstream devices → precision = 0.0"""
        g = simple_tree()
        alarming = {"ACC-01"}
        assert precision("ACC-02", alarming, g) == 0.0

    def test_candidate_itself_not_counted_in_downstream(self):
        """The candidate device itself should not be in its own blast radius for precision."""
        g = _make_graph(
            nodes=[_router("CR-01"), _switch("AGG-01"), _switch("ACC-01")],
            edges=[("CR-01", "AGG-01"), ("AGG-01", "ACC-01")],
        )
        alarming = {"ACC-01"}
        # Downstream of AGG-01 = {ACC-01}. ACC-01 is alarming.
        # precision = 1/1 = 1.0
        assert precision("AGG-01", alarming, g) == 1.0


# ===========================================================================
# Tests: time_first
# ===========================================================================

class TestTimeFirst:
    def test_earliest_alarm(self):
        """Candidate has the very first alarm in the storm → 1.0"""
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("DEV-A", timestamp=t0),
            _alarm("DEV-B", timestamp=t0 + timedelta(seconds=10)),
            _alarm("DEV-C", timestamp=t0 + timedelta(seconds=20)),
        ]
        assert time_first("DEV-A", alarms) == 1.0

    def test_delayed_alarm_30s(self):
        """Candidate's alarm is 30s after the first → score = 0.5"""
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("DEV-A", timestamp=t0),
            _alarm("DEV-B", timestamp=t0 + timedelta(seconds=30)),
        ]
        assert time_first("DEV-B", alarms) == pytest.approx(0.5)

    def test_delayed_alarm_60s_or_more(self):
        """Candidate's alarm is ≥60s after the first → score = 0.0"""
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("DEV-A", timestamp=t0),
            _alarm("DEV-B", timestamp=t0 + timedelta(seconds=60)),
        ]
        assert time_first("DEV-B", alarms) == 0.0

    def test_no_alarm_for_candidate(self):
        """Candidate has no alarm in the storm → 0.0"""
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("DEV-A", timestamp=t0),
            _alarm("DEV-B", timestamp=t0 + timedelta(seconds=5)),
        ]
        assert time_first("DEV-X", alarms) == 0.0

    def test_delayed_alarm_15s(self):
        """Candidate's alarm 15s after first → score = 0.75"""
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("DEV-A", timestamp=t0),
            _alarm("DEV-B", timestamp=t0 + timedelta(seconds=15)),
        ]
        assert time_first("DEV-B", alarms) == pytest.approx(0.75)


# ===========================================================================
# Tests: silence
# ===========================================================================

class TestSilence:
    def test_silent_neighbor(self):
        """Candidate has no alarm, neighbor is alarming → 1.0"""
        g = simple_tree()
        alarming = {"ACC-01", "ACC-02"}
        # AGG-01 is NOT in alarming, but its neighbors ACC-01 and ACC-02 are
        assert silence("AGG-01", alarming, g) == 1.0

    def test_has_alarm(self):
        """Candidate itself is alarming → 0.0 (not a silent failure)"""
        g = simple_tree()
        alarming = {"AGG-01", "ACC-01"}
        assert silence("AGG-01", alarming, g) == 0.0

    def test_not_adjacent_to_alarm_zone(self):
        """Candidate has no alarm and no alarming neighbors → 0.0"""
        g = simple_tree()
        alarming = {"ACC-03", "ACC-04"}
        # AGG-01 neighbors: CR-01, ACC-01, ACC-02 — none are alarming
        assert silence("AGG-01", alarming, g) == 0.0

    def test_silent_core_router(self):
        """Core router silent, its aggregation neighbor is alarming → 1.0"""
        g = simple_tree()
        alarming = {"AGG-01"}
        # CR-01 is NOT alarming, neighbor AGG-01 IS alarming
        assert silence("CR-01", alarming, g) == 1.0


# ===========================================================================
# Tests: direct_evidence
# ===========================================================================

class TestDirectEvidence:
    @pytest.mark.parametrize("alarm_type", [
        "device_unreachable", "power_failure", "hardware_fault",
        "server_unreachable", "device_degraded",
    ])
    def test_primary_fault_types(self, alarm_type: str):
        """Primary fault alarm types → 1.0"""
        alarms = [_alarm("DEV-A", alarm_type=alarm_type)]
        assert direct_evidence("DEV-A", alarms) == 1.0

    @pytest.mark.parametrize("alarm_type", [
        "link_down", "port_down", "interface_down",
    ])
    def test_secondary_fault_types(self, alarm_type: str):
        """Secondary fault alarm types → 0.6"""
        alarms = [_alarm("DEV-A", alarm_type=alarm_type)]
        assert direct_evidence("DEV-A", alarms) == 0.6

    @pytest.mark.parametrize("alarm_type", [
        "high_latency", "packet_loss", "high_cpu", "memory_warning",
    ])
    def test_indirect_alarm_types(self, alarm_type: str):
        """Indirect alarm types → 0.0"""
        alarms = [_alarm("DEV-A", alarm_type=alarm_type)]
        assert direct_evidence("DEV-A", alarms) == 0.0

    def test_no_alarm_for_candidate(self):
        """Candidate has no alarm → 0.0"""
        alarms = [_alarm("DEV-B", alarm_type="link_down")]
        assert direct_evidence("DEV-A", alarms) == 0.0

    def test_primary_beats_secondary(self):
        """When both primary and secondary alarms present → 1.0"""
        alarms = [
            _alarm("DEV-A", alarm_type="link_down"),
            Alarm(
                id="alarm-DEV-A-2", device_id="DEV-A",
                alarm_type="device_unreachable",
                severity=AlarmSeverity.CRITICAL,
                timestamp=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            ),
        ]
        assert direct_evidence("DEV-A", alarms) == 1.0

    def test_secondary_with_indirect(self):
        """Secondary alarm type with an indirect alarm → 0.6"""
        alarms = [
            _alarm("DEV-A", alarm_type="high_latency"),
            Alarm(
                id="alarm-DEV-A-2", device_id="DEV-A",
                alarm_type="link_down",
                severity=AlarmSeverity.CRITICAL,
                timestamp=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            ),
        ]
        assert direct_evidence("DEV-A", alarms) == 0.6


# ===========================================================================
# Tests: change_correlation
# ===========================================================================

class TestChangeCorrelation:
    def test_recent_change(self):
        """Config change 30 minutes before storm → 1.0"""
        storm = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        changes = [
            {"device_id": "DEV-A", "change_type": "config_push",
             "timestamp": storm - timedelta(minutes=30)},
        ]
        assert change_correlation("DEV-A", changes, storm) == 1.0

    def test_no_change(self):
        """No recent changes for this device → 0.0"""
        storm = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        changes = [
            {"device_id": "DEV-B", "change_type": "config_push",
             "timestamp": storm - timedelta(minutes=10)},
        ]
        assert change_correlation("DEV-A", changes, storm) == 0.0

    def test_old_change_beyond_60_min(self):
        """Change 90 minutes before storm → 0.0 (outside 60-minute window)"""
        storm = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        changes = [
            {"device_id": "DEV-A", "change_type": "firmware_update",
             "timestamp": storm - timedelta(minutes=90)},
        ]
        assert change_correlation("DEV-A", changes, storm) == 0.0

    def test_change_exactly_at_boundary(self):
        """Change exactly 60 minutes before storm → still counts (boundary inclusive)"""
        storm = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        changes = [
            {"device_id": "DEV-A", "change_type": "config_push",
             "timestamp": storm - timedelta(minutes=60)},
        ]
        assert change_correlation("DEV-A", changes, storm) == 1.0

    def test_change_after_storm(self):
        """Change AFTER storm started → 0.0 (not relevant)"""
        storm = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        changes = [
            {"device_id": "DEV-A", "change_type": "config_push",
             "timestamp": storm + timedelta(minutes=5)},
        ]
        assert change_correlation("DEV-A", changes, storm) == 0.0

    def test_empty_changes_list(self):
        """No changes at all → 0.0"""
        storm = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        assert change_correlation("DEV-A", [], storm) == 0.0
