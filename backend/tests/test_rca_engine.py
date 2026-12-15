# ABOUTME: TDD tests for the RCA engine orchestration layer.
# ABOUTME: Tests generate_candidates, score_candidate, filter_maintenance_decoys, analyze_storm.

from datetime import datetime, timedelta, timezone

import networkx as nx
import pytest

from app.schemas import AlarmSeverity, DeviceType
from app.schemas.alarm import Alarm
from app.services.rca_engine import (
    SIGNAL_WEIGHTS,
    analyze_storm,
    filter_maintenance_decoys,
    generate_candidates,
    score_candidate,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_graph(nodes: list[tuple[str, dict]], edges: list[tuple[str, str]]) -> nx.Graph:
    g = nx.Graph()
    for nid, attrs in nodes:
        g.add_node(nid, **attrs)
    for s, t in edges:
        g.add_edge(s, t)
    return g


def _r(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.ROUTER, "name": name})


def _s(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.SWITCH, "name": name})


def _alarm(device_id: str, alarm_type: str = "high_cpu",
           severity: AlarmSeverity = AlarmSeverity.MAJOR,
           ts: datetime | None = None) -> Alarm:
    return Alarm(
        id=f"alarm-{device_id}",
        device_id=device_id,
        alarm_type=alarm_type,
        severity=severity,
        timestamp=ts or datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
        cleared=False,
    )


# ---------------------------------------------------------------------------
# Standard test topology
#
#   CR-01 ─── AGG-01 ─── ACC-01
#     │               ─── ACC-02
#     │
#   CR-01 ─── AGG-02 ─── ACC-03
#                     ─── ACC-04
# ---------------------------------------------------------------------------

def standard_tree() -> nx.Graph:
    return _make_graph(
        [_r("CR-01"), _s("AGG-01"), _s("AGG-02"),
         _s("ACC-01"), _s("ACC-02"), _s("ACC-03"), _s("ACC-04")],
        [("CR-01", "AGG-01"), ("CR-01", "AGG-02"),
         ("AGG-01", "ACC-01"), ("AGG-01", "ACC-02"),
         ("AGG-02", "ACC-03"), ("AGG-02", "ACC-04")],
    )


# ===========================================================================
# Tests: generate_candidates
# ===========================================================================

class TestGenerateCandidates:
    def test_includes_alarming_devices(self):
        """All alarming devices are candidates."""
        g = standard_tree()
        alarming = {"ACC-01", "ACC-02"}
        result = generate_candidates(g, alarming)
        assert "ACC-01" in result
        assert "ACC-02" in result

    def test_includes_upstream_neighbors(self):
        """Upstream neighbors (1-hop) of alarming devices are candidates."""
        g = standard_tree()
        alarming = {"ACC-01", "ACC-02"}
        result = generate_candidates(g, alarming)
        assert "AGG-01" in result

    def test_includes_silent_neighbors(self):
        """Non-alarming neighbors of alarming devices are candidates (silent failure)."""
        g = standard_tree()
        alarming = {"ACC-01"}
        result = generate_candidates(g, alarming)
        # AGG-01 is a neighbor of ACC-01 but not alarming → silent candidate
        assert "AGG-01" in result

    def test_no_duplicates(self):
        """Each candidate appears only once."""
        g = standard_tree()
        alarming = {"ACC-01", "ACC-02"}
        result = generate_candidates(g, alarming)
        assert len(result) == len(set(result))


# ===========================================================================
# Tests: score_candidate
# ===========================================================================

class TestScoreCandidate:
    def test_weighted_sum(self):
        """Composite score is the weighted sum of all 6 signals."""
        g = standard_tree()
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("AGG-01", "link_down", ts=t0),
            _alarm("ACC-01", ts=t0 + timedelta(seconds=5)),
            _alarm("ACC-02", ts=t0 + timedelta(seconds=8)),
        ]
        alarming = {"AGG-01", "ACC-01", "ACC-02"}
        candidate = score_candidate(
            "AGG-01", g, alarms, alarming,
            maintenance_devices=[], recent_changes=[],
        )
        assert candidate.device_id == "AGG-01"
        assert 0.0 <= candidate.score <= 1.0
        # Verify the score is sum(weight * signal) across all 6 signals
        expected = (
            SIGNAL_WEIGHTS["coverage"] * candidate.signals.coverage
            + SIGNAL_WEIGHTS["precision"] * candidate.signals.precision
            + SIGNAL_WEIGHTS["time_first"] * candidate.signals.time_first
            + SIGNAL_WEIGHTS["silence"] * candidate.signals.silence
            + SIGNAL_WEIGHTS["direct_evidence"] * candidate.signals.direct_evidence
            + SIGNAL_WEIGHTS["change_correlation"] * candidate.signals.change_correlation
        )
        assert candidate.score == pytest.approx(expected)

    def test_rank_is_zero(self):
        """score_candidate sets rank=0; caller assigns final rank."""
        g = standard_tree()
        alarms = [_alarm("ACC-01")]
        candidate = score_candidate(
            "ACC-01", g, alarms, {"ACC-01"},
            maintenance_devices=[], recent_changes=[],
        )
        assert candidate.rank == 0

    def test_device_metadata_from_graph(self):
        """Candidate gets name and type from graph node attributes."""
        g = standard_tree()
        alarms = [_alarm("AGG-01", "link_down")]
        candidate = score_candidate(
            "AGG-01", g, alarms, {"AGG-01"},
            maintenance_devices=[], recent_changes=[],
        )
        assert candidate.device_name == "AGG-01"
        assert candidate.device_type == DeviceType.SWITCH


# ===========================================================================
# Tests: filter_maintenance_decoys
# ===========================================================================

class TestFilterMaintenanceDecoys:
    def test_keep_maintenance_device_with_dependency(self):
        """Maintenance device that IS upstream of alarms → keep."""
        g = standard_tree()
        alarming = {"ACC-01", "ACC-02"}
        alarms = [_alarm("ACC-01"), _alarm("ACC-02")]
        candidates = [
            score_candidate("AGG-01", g, alarms, alarming, ["AGG-01"], []),
        ]
        result = filter_maintenance_decoys(candidates, g, alarming, ["AGG-01"])
        assert len(result) == 1

    def test_remove_maintenance_decoy(self):
        """Maintenance device NOT upstream of any alarm → remove (coincidence)."""
        g = standard_tree()
        alarming = {"ACC-01", "ACC-02"}
        alarms = [_alarm("ACC-01"), _alarm("ACC-02")]
        candidates = [
            score_candidate("AGG-02", g, alarms, alarming, ["AGG-02"], []),
        ]
        result = filter_maintenance_decoys(candidates, g, alarming, ["AGG-02"])
        assert len(result) == 0

    def test_non_maintenance_always_kept(self):
        """Non-maintenance devices pass through filter unchanged."""
        g = standard_tree()
        alarming = {"ACC-01"}
        alarms = [_alarm("ACC-01")]
        candidates = [
            score_candidate("AGG-01", g, alarms, alarming, [], []),
        ]
        result = filter_maintenance_decoys(candidates, g, alarming, [])
        assert len(result) == 1


# ===========================================================================
# Tests: analyze_storm (full pipeline)
# ===========================================================================

class TestAnalyzeStorm:
    def test_single_fault_clear_root_cause(self):
        """AGG-01 fails → ACC-01, ACC-02 alarm. AGG-01 should be #1 candidate."""
        g = standard_tree()
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("AGG-01", "link_down", ts=t0),
            _alarm("ACC-01", "device_unreachable", ts=t0 + timedelta(seconds=2)),
            _alarm("ACC-02", "device_unreachable", ts=t0 + timedelta(seconds=3)),
        ]
        result = analyze_storm(g, alarms)
        assert len(result) > 0
        assert result[0].device_id == "AGG-01"
        assert result[0].rank == 1
        assert result[0].confidence > 0.0

    def test_sorted_by_score_descending(self):
        """Candidates are returned sorted by score, highest first."""
        g = standard_tree()
        alarms = [
            _alarm("ACC-01"), _alarm("ACC-02"),
            _alarm("ACC-03"), _alarm("ACC-04"),
        ]
        result = analyze_storm(g, alarms)
        for i in range(len(result) - 1):
            assert result[i].score >= result[i + 1].score

    def test_ranks_assigned_sequentially(self):
        """Ranks are 1, 2, 3, ... based on score order."""
        g = standard_tree()
        alarms = [
            _alarm("ACC-01"), _alarm("ACC-02"),
            _alarm("ACC-03"),
        ]
        result = analyze_storm(g, alarms)
        for i, candidate in enumerate(result):
            assert candidate.rank == i + 1

    def test_confidence_on_top_candidate(self):
        """Top candidate gets a confidence score > 0."""
        g = standard_tree()
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("AGG-01", "link_down", ts=t0),
            _alarm("ACC-01", ts=t0 + timedelta(seconds=1)),
        ]
        result = analyze_storm(g, alarms)
        assert result[0].confidence > 0.0

    def test_maintenance_decoy_filtered(self):
        """Device in maintenance with no dependency path is removed."""
        g = standard_tree()
        alarms = [_alarm("ACC-01"), _alarm("ACC-02")]
        result = analyze_storm(
            g, alarms, maintenance_devices=["AGG-02"],
        )
        result_ids = {c.device_id for c in result}
        assert "AGG-02" not in result_ids

    def test_empty_alarms(self):
        """No alarms → no candidates."""
        g = standard_tree()
        result = analyze_storm(g, [])
        assert result == []

    def test_with_recent_changes(self):
        """Recent change on a device boosts its score."""
        g = standard_tree()
        t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        alarms = [
            _alarm("ACC-01", ts=t0),
            _alarm("ACC-02", ts=t0 + timedelta(seconds=5)),
        ]
        changes = [
            {"device_id": "AGG-01", "change_type": "config_push",
             "timestamp": t0 - timedelta(minutes=15)},
        ]

        result_with_change = analyze_storm(g, alarms, recent_changes=changes)
        result_without = analyze_storm(g, alarms)

        # AGG-01 should score higher with the change
        agg01_with = next(c for c in result_with_change if c.device_id == "AGG-01")
        agg01_without = next(c for c in result_without if c.device_id == "AGG-01")
        assert agg01_with.score > agg01_without.score
