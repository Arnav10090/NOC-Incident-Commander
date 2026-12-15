# ABOUTME: REST endpoints for scenario lifecycle: list, get, run one, run all.
# ABOUTME: Stateless — reads YAML definitions and runs the RCA engine in-memory.

from fastapi import APIRouter, HTTPException

from app.schemas.scenario import Scenario, ScenarioResult
from app.services.scenario_runner import (
    load_all_scenarios,
    load_scenario,
    run_all_scenarios,
    run_scenario,
)
from app.services.topology_generator import generate_topology

router = APIRouter()


@router.get("/", response_model=list[Scenario])
async def list_scenarios():
    """Return all loaded scenario definitions."""
    return load_all_scenarios()


@router.get("/{scenario_id}", response_model=Scenario)
async def get_scenario(scenario_id: str):
    """Return a single scenario by ID."""
    try:
        return load_scenario(scenario_id)
    except ValueError:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")


@router.post("/{scenario_id}/run", response_model=ScenarioResult)
async def run_single_scenario(scenario_id: str):
    """Execute one scenario against the RCA engine and return the result."""
    try:
        scenario = load_scenario(scenario_id)
    except ValueError:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")

    topo = generate_topology()
    return run_scenario(scenario, topo)


@router.post("/run-all", response_model=list[ScenarioResult])
async def run_all():
    """Execute all 30 scenarios and return their results."""
    topo = generate_topology()
    return run_all_scenarios(topo)
