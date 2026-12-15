# ABOUTME: Loads YAML scenario definitions and runs them through the RCA engine.
# ABOUTME: Compares engine output to ground truth for top-1, top-3 match and MRR.

import time
from pathlib import Path

import networkx as nx
import yaml

from app.schemas.scenario import FaultSpec, Scenario, ScenarioResult
from app.services.fault_injector import inject_faults
from app.services.rca_engine import analyze_storm
from app.services.topology_generator import generate_topology

SCENARIO_DIR = Path(__file__).resolve().parent.parent.parent.parent / "scenarios"


def load_scenario(scenario_id: str) -> Scenario:
    """Find and load a scenario YAML by ID from any subdirectory."""
    for yaml_path in SCENARIO_DIR.rglob("*.yaml"):
        with open(yaml_path) as f:
            data = yaml.safe_load(f)
        if data.get("id") == scenario_id:
            return Scenario(**data)
    raise ValueError(f"Scenario not found: {scenario_id}")


def load_all_scenarios() -> list[Scenario]:
    """Load all YAML scenario files from SCENARIO_DIR."""
    scenarios = []
    for yaml_path in sorted(SCENARIO_DIR.rglob("*.yaml")):
        with open(yaml_path) as f:
            data = yaml.safe_load(f)
        scenarios.append(Scenario(**data))
    return scenarios


def run_scenario(
    scenario: Scenario,
    base_topology: nx.Graph | None = None,
) -> ScenarioResult:
    """Execute a single scenario against the RCA engine.

    1. Use base_topology or generate default
    2. Inject faults to get modified topology + alarms
    3. Call analyze_storm()
    4. Compare candidates to ground_truth
    5. Return ScenarioResult with timing
    """
    if base_topology is None:
        base_topology = generate_topology()

    maintenance_devices = []
    if scenario.category == "maintenance_decoy":
        maintenance_devices = _extract_maintenance_devices(scenario)

    start = time.perf_counter_ns()

    modified_topo, alarms = inject_faults(base_topology, scenario.faults)
    candidates = analyze_storm(
        modified_topo, alarms, maintenance_devices=maintenance_devices,
    )

    elapsed_ms = int((time.perf_counter_ns() - start) / 1_000_000)

    ground_truth_set = set(scenario.ground_truth)
    top1_match = (
        len(candidates) > 0
        and candidates[0].device_id in ground_truth_set
    )
    top3_match = any(
        c.device_id in ground_truth_set for c in candidates[:3]
    )
    mrr = _compute_mrr(candidates, ground_truth_set)
    confidence = candidates[0].confidence if candidates else 0.0

    return ScenarioResult(
        scenario_id=scenario.id,
        top1_match=top1_match,
        top3_match=top3_match,
        mrr=mrr,
        confidence=confidence,
        time_ms=elapsed_ms,
        candidates=candidates,
    )


def run_all_scenarios(
    base_topology: nx.Graph | None = None,
) -> list[ScenarioResult]:
    """Load all scenarios and run each, returning all results."""
    if base_topology is None:
        base_topology = generate_topology()
    scenarios = load_all_scenarios()
    return [run_scenario(s, base_topology) for s in scenarios]


def _compute_mrr(candidates: list, ground_truth_set: set[str]) -> float:
    """Compute MRR: 1/rank of first correct candidate, 0 if not found."""
    for c in candidates:
        if c.device_id in ground_truth_set:
            return 1.0 / c.rank
    return 0.0


def _extract_maintenance_devices(scenario: Scenario) -> list[str]:
    """For maintenance_decoy scenarios, devices NOT in ground_truth are decoys."""
    ground_set = set(scenario.ground_truth)
    return [
        f.device_id for f in scenario.faults
        if f.device_id not in ground_set and f.fault_type != "silent"
    ]
