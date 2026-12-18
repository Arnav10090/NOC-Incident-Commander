# ABOUTME: Pydantic schemas for scenarios, results, evaluation, and AI controls.
# ABOUTME: Matches the shared contract in CONTEXT.md exactly.

from datetime import datetime

from pydantic import BaseModel

from app.schemas import AlarmSeverity
from app.schemas.incident import Candidate
from app.schemas.topology import Topology


class FaultSpec(BaseModel):
    device_id: str
    fault_type: str
    alarms: list[dict]


class Scenario(BaseModel):
    id: str
    name: str
    category: str
    description: str
    difficulty: str = "medium"
    topology_override: Topology | None = None
    faults: list[FaultSpec]
    ground_truth: list[str]


class ScenarioResult(BaseModel):
    scenario_id: str
    top1_match: bool
    top3_match: bool
    mrr: float
    confidence: float
    time_ms: int
    candidates: list[Candidate]


class CalibrationBucket(BaseModel):
    predicted: float
    actual: float
    count: int


class EvalSummary(BaseModel):
    top1_accuracy: float
    top3_accuracy: float
    mean_mrr: float
    mean_mttr_ms: int
    calibration_error: float
    by_category: dict[str, dict]
    baselines: dict[str, dict] = {}
    calibration_buckets: list[CalibrationBucket] = []


class AIControl(BaseModel):
    id: str
    name: str
    description: str
    status: str
    evidence: str
    last_verified: datetime
