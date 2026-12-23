# ABOUTME: TDD tests for the escalation grouping algorithm.
# ABOUTME: Tests filter_resolved, cooldown_check, group_incidents with Union-Find merging.

import networkx as nx

from app.services.escalation_grouper import (
    cooldown_check,
    filter_resolved,
    group_incidents,
)


# ---------------------------------------------------------------------------
# Shared test topology
#
#   CR-01 ── CR-02
#     │        │
#   AGG-01   AGG-02
#     │        │
#   ACC-01   ACC-02
#     │        │
#   SRV-01   SRV-02
#
#   FW-01 ── AGG-03 ── ACC-03 ── SRV-03  (isolated from CR-*)
# ---------------------------------------------------------------------------

def make_test_graph():
    g = nx.Graph()
    for nid, ntype in [("CR-01", "router"), ("CR-02", "router"),
                       ("AGG-01", "switch"), ("AGG-02", "switch"), ("AGG-03", "switch"),
                       ("ACC-01", "switch"), ("ACC-02", "switch"), ("ACC-03", "switch"),
                       ("SRV-01", "server"), ("SRV-02", "server"), ("SRV-03", "server"),
                       ("FW-01", "firewall")]:
        g.add_node(nid, type=ntype)
    for s, t in [("CR-01", "CR-02"), ("CR-01", "AGG-01"), ("CR-02", "AGG-02"),
                 ("AGG-01", "ACC-01"), ("AGG-02", "ACC-02"),
                 ("ACC-01", "SRV-01"), ("ACC-02", "SRV-02"),
                 ("FW-01", "AGG-03"), ("AGG-03", "ACC-03"), ("ACC-03", "SRV-03")]:
        g.add_edge(s, t)
    return g


# ===========================================================================
# Tests: filter_resolved
# ===========================================================================

class TestFilterResolved:
    def test_skips_approved(self):
        incidents = [
            {"id": "INC-001", "status": "approved", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        result = filter_resolved(incidents)
        assert len(result) == 1
        assert result[0]["id"] == "INC-002"

    def test_skips_rejected(self):
        incidents = [
            {"id": "INC-001", "status": "rejected", "storm_id": "S-001", "severity": "critical"},
        ]
        result = filter_resolved(incidents)
        assert len(result) == 0

    def test_keeps_investigating(self):
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "awaiting_approval", "storm_id": "S-002", "severity": "major"},
            {"id": "INC-003", "status": "escalated", "storm_id": "S-003", "severity": "minor"},
        ]
        result = filter_resolved(incidents)
        assert len(result) == 3


# ===========================================================================
# Tests: cooldown_check
# ===========================================================================

class TestCooldownCheck:
    def test_adds_to_existing_group_by_shared_device(self):
        new_incidents = [
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        active_groups = [
            {
                "id": "GRP-001",
                "incident_ids": ["INC-001"],
                "device_ids": ["CR-01", "AGG-01", "ACC-01"],
                "root_cause_id": "CR-01",
            },
        ]
        storm_map = {"S-002": {"device_ids": ["ACC-01", "SRV-01"]}}
        candidate_map = {"INC-002": {"device_id": "SRV-01", "device_type": "server", "confidence": 0.70}}

        added, remaining = cooldown_check(new_incidents, active_groups, storm_map, candidate_map)

        assert len(added) == 1
        assert added[0]["id"] == "INC-002"
        assert len(remaining) == 0
        assert "INC-002" in active_groups[0]["incident_ids"]
        assert "SRV-01" in active_groups[0]["device_ids"]

    def test_adds_to_existing_group_by_same_rca(self):
        new_incidents = [
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        active_groups = [
            {
                "id": "GRP-001",
                "incident_ids": ["INC-001"],
                "device_ids": ["CR-01", "AGG-01"],
                "root_cause_id": "CR-01",
            },
        ]
        storm_map = {"S-002": {"device_ids": ["AGG-02", "ACC-02"]}}
        candidate_map = {"INC-002": {"device_id": "CR-01", "device_type": "router", "confidence": 0.68}}

        added, remaining = cooldown_check(new_incidents, active_groups, storm_map, candidate_map)

        assert len(added) == 1
        assert len(remaining) == 0
        assert "INC-002" in active_groups[0]["incident_ids"]

    def test_no_match_remains(self):
        new_incidents = [
            {"id": "INC-003", "status": "investigating", "storm_id": "S-003", "severity": "major"},
        ]
        active_groups = [
            {
                "id": "GRP-001",
                "incident_ids": ["INC-001"],
                "device_ids": ["CR-01", "AGG-01"],
                "root_cause_id": "CR-01",
            },
        ]
        storm_map = {"S-003": {"device_ids": ["FW-01", "AGG-03"]}}
        candidate_map = {"INC-003": {"device_id": "FW-01", "device_type": "firewall", "confidence": 0.91}}

        added, remaining = cooldown_check(new_incidents, active_groups, storm_map, candidate_map)

        assert len(added) == 0
        assert len(remaining) == 1
        assert remaining[0]["id"] == "INC-003"


# ===========================================================================
# Tests: group_incidents
# ===========================================================================

class TestGroupIncidents:
    def test_single_incident_one_group(self):
        graph = make_test_graph()
        incidents = [{"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"}]
        storm_map = {"S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01", "SRV-01"]}}
        candidate_map = {"INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87}}

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert groups[0]["incident_ids"] == ["INC-001"]

    def test_two_unrelated_incidents_two_groups(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01", "SRV-01"]},
            "S-002": {"device_ids": ["FW-01", "AGG-03", "SRV-03"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
            "INC-002": {"device_id": "FW-01", "device_type": "firewall", "confidence": 0.91},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 2
        all_incident_ids = {inc_id for g in groups for inc_id in g["incident_ids"]}
        assert all_incident_ids == {"INC-001", "INC-002"}

    def test_shared_device_merges(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01"]},
            "S-002": {"device_ids": ["ACC-01", "SRV-01"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
            "INC-002": {"device_id": "SRV-01", "device_type": "server", "confidence": 0.70},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert set(groups[0]["incident_ids"]) == {"INC-001", "INC-002"}

    def test_same_rca_merges(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01"]},
            "S-002": {"device_ids": ["AGG-02", "ACC-02", "SRV-02"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
            "INC-002": {"device_id": "CR-01", "device_type": "router", "confidence": 0.72},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert set(groups[0]["incident_ids"]) == {"INC-001", "INC-002"}

    def test_neighbor_rca_merges(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01"]},
            "S-002": {"device_ids": ["CR-02", "AGG-02"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
            "INC-002": {"device_id": "CR-02", "device_type": "router", "confidence": 0.75},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert set(groups[0]["incident_ids"]) == {"INC-001", "INC-002"}

    def test_three_incidents_transitive_merge(self):
        """A shares device with B, B shares RCA with C → all 3 in 1 group."""
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
            {"id": "INC-003", "status": "investigating", "storm_id": "S-003", "severity": "minor"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01"]},
            "S-002": {"device_ids": ["ACC-01", "SRV-01"]},
            "S-003": {"device_ids": ["AGG-02", "ACC-02"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
            "INC-002": {"device_id": "CR-02", "device_type": "router", "confidence": 0.72},
            "INC-003": {"device_id": "CR-02", "device_type": "router", "confidence": 0.65},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert set(groups[0]["incident_ids"]) == {"INC-001", "INC-002", "INC-003"}

    def test_group_category_from_root_cause(self):
        graph = make_test_graph()
        incidents = [{"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"}]
        storm_map = {"S-001": {"device_ids": ["CR-01", "AGG-01"]}}
        candidate_map = {"INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87}}

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert groups[0]["category"] == "routing"

    def test_group_severity_is_highest(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "warning"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "critical"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01"]},
            "S-002": {"device_ids": ["ACC-01", "SRV-01"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
            "INC-002": {"device_id": "SRV-01", "device_type": "server", "confidence": 0.70},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert groups[0]["severity"] == "critical"

    def test_group_root_cause_highest_confidence(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01"]},
            "S-002": {"device_ids": ["CR-01", "AGG-02"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.72},
            "INC-002": {"device_id": "AGG-02", "device_type": "switch", "confidence": 0.91},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert groups[0]["root_cause_id"] == "AGG-02"

    def test_no_rca_groups_by_devices_only(self):
        graph = make_test_graph()
        incidents = [
            {"id": "INC-001", "status": "investigating", "storm_id": "S-001", "severity": "critical"},
            {"id": "INC-002", "status": "investigating", "storm_id": "S-002", "severity": "major"},
        ]
        storm_map = {
            "S-001": {"device_ids": ["CR-01", "AGG-01", "ACC-01"]},
            "S-002": {"device_ids": ["ACC-01", "SRV-01"]},
        }
        candidate_map = {
            "INC-001": {"device_id": "CR-01", "device_type": "router", "confidence": 0.87},
        }

        groups = group_incidents(incidents, storm_map, candidate_map, graph)

        assert len(groups) == 1
        assert set(groups[0]["incident_ids"]) == {"INC-001", "INC-002"}
