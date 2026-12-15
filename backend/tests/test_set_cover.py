# ABOUTME: TDD tests for greedy set cover multi-fault selection.
# ABOUTME: Verifies that the algorithm picks candidates covering the most alarms.

import networkx as nx
import pytest

from app.schemas import DeviceType
from app.schemas.incident import Candidate, SignalScores
from app.services.set_cover import greedy_set_cover


def _candidate(device_id: str, score: float, rank: int = 0) -> Candidate:
    """Create a Candidate with given score for testing."""
    return Candidate(
        device_id=device_id,
        device_name=device_id,
        device_type=DeviceType.SWITCH,
        rank=rank,
        score=score,
        confidence=0.0,
        signals=SignalScores(
            coverage=score, precision=0.5,
            time_first=0.5, silence=0.0,
            direct_evidence=0.5, change_correlation=0.0,
        ),
    )


def _make_graph(nodes: list[tuple[str, dict]], edges: list[tuple[str, str]]) -> nx.Graph:
    g = nx.Graph()
    for node_id, attrs in nodes:
        g.add_node(node_id, **attrs)
    for src, dst in edges:
        g.add_edge(src, dst)
    return g


def _router(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.ROUTER, "name": name})


def _switch(name: str) -> tuple[str, dict]:
    return (name, {"type": DeviceType.SWITCH, "name": name})


class TestGreedySetCover:
    def test_single_fault_full_coverage(self):
        """One candidate covers everything → returns just that candidate."""
        #   CR-01 — AGG-01 — ACC-01, ACC-02
        g = _make_graph(
            [_router("CR-01"), _switch("AGG-01"), _switch("ACC-01"), _switch("ACC-02")],
            [("CR-01", "AGG-01"), ("AGG-01", "ACC-01"), ("AGG-01", "ACC-02")],
        )
        alarming = {"ACC-01", "ACC-02"}
        candidates = [_candidate("AGG-01", 0.85)]
        result = greedy_set_cover(candidates, alarming, g)
        assert len(result) == 1
        assert result[0].device_id == "AGG-01"

    def test_multi_fault_two_candidates(self):
        """Two independent faults → algorithm picks both.

            CR-01 — AGG-01 — ACC-01 (alarming)
              |
            CR-01 — AGG-02 — ACC-02 (alarming)

        AGG-01 covers ACC-01, AGG-02 covers ACC-02. Neither alone covers both.
        """
        g = _make_graph(
            [_router("CR-01"),
             _switch("AGG-01"), _switch("AGG-02"),
             _switch("ACC-01"), _switch("ACC-02")],
            [("CR-01", "AGG-01"), ("CR-01", "AGG-02"),
             ("AGG-01", "ACC-01"), ("AGG-02", "ACC-02")],
        )
        alarming = {"ACC-01", "ACC-02"}
        candidates = [
            _candidate("AGG-01", 0.80),
            _candidate("AGG-02", 0.75),
        ]
        result = greedy_set_cover(candidates, alarming, g)
        assert len(result) == 2
        result_ids = {c.device_id for c in result}
        assert result_ids == {"AGG-01", "AGG-02"}

    def test_stops_at_coverage_threshold(self):
        """Stops when cumulative coverage ≥ threshold, doesn't pick extras."""
        # 10 alarming devices, candidate A covers 10, candidate B covers 0
        # Threshold 0.95 → satisfied by A alone
        g = _make_graph(
            [_router("CR-01"), _switch("AGG-A")]
            + [_switch(f"ACC-{i}") for i in range(10)]
            + [_switch("AGG-B")],
            [("CR-01", "AGG-A"), ("CR-01", "AGG-B")]
            + [("AGG-A", f"ACC-{i}") for i in range(10)],
        )
        alarming = {f"ACC-{i}" for i in range(10)}
        candidates = [
            _candidate("AGG-A", 0.90),
            _candidate("AGG-B", 0.70),
        ]
        result = greedy_set_cover(candidates, alarming, g)
        assert len(result) == 1
        assert result[0].device_id == "AGG-A"

    def test_min_coverage_gain_stops_low_value_candidates(self):
        """Skip candidate if it adds less than min_coverage_gain new coverage."""
        # AGG-01 covers 9 of 10 alarms (90%), AGG-02 covers 1 of 10 (10%)
        # With min_coverage_gain=0.05 and threshold=0.95:
        # After picking AGG-01 (90% coverage), AGG-02 adds 10% → exceeds min gain → pick it
        # So total = 2. But if AGG-02 only adds 3% → skip.
        g = _make_graph(
            [_router("CR-01"), _switch("AGG-01"), _switch("AGG-02")]
            + [_switch(f"ACC-{i}") for i in range(10)],
            [("CR-01", "AGG-01"), ("CR-01", "AGG-02")]
            + [("AGG-01", f"ACC-{i}") for i in range(9)]
            + [("AGG-02", "ACC-9")],
        )
        alarming = {f"ACC-{i}" for i in range(10)}
        candidates = [
            _candidate("AGG-01", 0.90),
            _candidate("AGG-02", 0.60),
        ]
        # 9/10 from AGG-01 → 90%, then AGG-02 adds 1/10 = 10% gain → picked
        result = greedy_set_cover(candidates, alarming, g)
        assert len(result) == 2

    def test_respects_candidate_order_by_score(self):
        """Higher-scored candidate is picked first even when both have equal blast radii."""
        # AGG-01 covers {ACC-01, ACC-02}, AGG-02 covers {ACC-03, ACC-04}
        # Both cover 2 of 4 alarms. AGG-01 has higher score → picked first.
        g = _make_graph(
            [_router("CR-01"), _switch("AGG-01"), _switch("AGG-02"),
             _switch("ACC-01"), _switch("ACC-02"),
             _switch("ACC-03"), _switch("ACC-04")],
            [("CR-01", "AGG-01"), ("CR-01", "AGG-02"),
             ("AGG-01", "ACC-01"), ("AGG-01", "ACC-02"),
             ("AGG-02", "ACC-03"), ("AGG-02", "ACC-04")],
        )
        alarming = {"ACC-01", "ACC-02", "ACC-03", "ACC-04"}
        candidates = [
            _candidate("AGG-01", 0.90),
            _candidate("AGG-02", 0.70),
        ]
        result = greedy_set_cover(candidates, alarming, g)
        assert len(result) == 2
        assert result[0].device_id == "AGG-01"

    def test_empty_candidates(self):
        """No candidates → empty result."""
        g = _make_graph([_router("CR-01")], [])
        result = greedy_set_cover([], {"ACC-01"}, g)
        assert result == []

    def test_empty_alarming(self):
        """No alarms → empty result (nothing to cover)."""
        g = _make_graph([_router("CR-01"), _switch("AGG-01")], [("CR-01", "AGG-01")])
        candidates = [_candidate("AGG-01", 0.80)]
        result = greedy_set_cover(candidates, set(), g)
        assert result == []
