# ABOUTME: Tests for scenario loading, execution, and result computation.
# ABOUTME: Written before implementation following TDD red-green-refactor.

import pytest

from app.services.topology_generator import generate_topology
from app.services.scenario_runner import load_scenario, load_all_scenarios, run_scenario


class TestScenarioRunner:
    def test_load_scenario(self):
        """Load a known scenario by ID, verify fields."""
        scenario = load_scenario("sf-01")
        assert scenario.id == "sf-01"
        assert scenario.name.startswith("SF-01")
        assert scenario.category == "single_fault"
        assert scenario.difficulty == "easy"
        assert len(scenario.faults) > 0
        assert len(scenario.ground_truth) > 0

    def test_load_all_scenarios(self):
        """All 30 scenarios load without errors."""
        scenarios = load_all_scenarios()
        assert len(scenarios) == 30

    def test_all_scenarios_have_ground_truth(self):
        """Every scenario has at least one ground truth device."""
        scenarios = load_all_scenarios()
        for s in scenarios:
            assert len(s.ground_truth) >= 1, f"Scenario {s.id} has no ground truth"

    def test_scenario_ids_unique(self):
        """All scenario IDs are unique."""
        scenarios = load_all_scenarios()
        ids = [s.id for s in scenarios]
        assert len(ids) == len(set(ids)), "Duplicate scenario IDs found"

    def test_all_categories_covered(self):
        """All 8 scenario categories are represented."""
        scenarios = load_all_scenarios()
        categories = {s.category for s in scenarios}
        expected = {
            "single_fault", "multi_fault", "silent_failure",
            "maintenance_decoy", "backup_path", "shared_risk",
            "cascading", "ambiguous",
        }
        assert categories == expected

    def test_ground_truth_devices_exist_in_topology(self):
        """Ground truth device IDs exist in the generated topology."""
        topo = generate_topology()
        scenarios = load_all_scenarios()
        node_ids = set(topo.nodes())
        for s in scenarios:
            if s.topology_override is None:
                for device_id in s.ground_truth:
                    assert device_id in node_ids, (
                        f"Scenario {s.id}: ground truth '{device_id}' not in topology"
                    )

    def test_fault_devices_exist_in_topology(self):
        """All faulted device IDs exist in the generated topology."""
        topo = generate_topology()
        scenarios = load_all_scenarios()
        node_ids = set(topo.nodes())
        for s in scenarios:
            if s.topology_override is None:
                for fault in s.faults:
                    assert fault.device_id in node_ids, (
                        f"Scenario {s.id}: fault device '{fault.device_id}' not in topology"
                    )

    def test_run_single_scenario(self):
        """Run SF-01 and get a ScenarioResult with candidates."""
        topo = generate_topology()
        scenario = load_scenario("sf-01")
        result = run_scenario(scenario, topo)

        assert result.scenario_id == "sf-01"
        assert len(result.candidates) > 0
        assert result.time_ms >= 0

    def test_top1_match_detection(self):
        """When engine finds correct root cause, top1_match = True."""
        topo = generate_topology()
        scenario = load_scenario("sf-02")
        result = run_scenario(scenario, topo)

        assert result.top1_match is True, (
            f"Expected AGG-01 as top candidate, got {result.candidates[0].device_id}"
        )

    def test_mrr_computation(self):
        """MRR is 1/rank of first correct candidate."""
        topo = generate_topology()
        scenario = load_scenario("sf-01")
        result = run_scenario(scenario, topo)

        if result.top1_match:
            assert result.mrr == 1.0
        else:
            assert 0.0 < result.mrr <= 1.0

    def test_load_nonexistent_scenario_raises(self):
        """Loading a nonexistent scenario ID raises ValueError."""
        with pytest.raises(ValueError):
            load_scenario("nonexistent-99")
