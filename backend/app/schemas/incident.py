# ABOUTME: Pydantic schemas for incidents, candidates, and timeline events.
# ABOUTME: Matches the shared contract in CONTEXT.md exactly.

from datetime import datetime

from pydantic import BaseModel

from app.schemas import DeviceType, IncidentStatus


class SignalScores(BaseModel):
    coverage: float
    precision: float
    time_first: float
    silence: float
    direct_evidence: float
    change_correlation: float


class Candidate(BaseModel):
    device_id: str
    device_name: str
    device_type: DeviceType
    rank: int
    score: float
    confidence: float
    signals: SignalScores


class Incident(BaseModel):
    id: str
    storm_id: str
    status: IncidentStatus
    candidates: list[Candidate]
    top_candidate: Candidate | None = None
    alarm_count: int
    affected_device_count: int
    created_at: datetime
    resolved_at: datetime | None = None


class TimelineEvent(BaseModel):
    id: str
    incident_id: str
    event_type: str
    timestamp: datetime
    description: str
    metadata: dict = {}


class IncidentCreate(BaseModel):
    storm_id: str
    maintenance_devices: list[str] = []
    recent_changes: list[dict] = []
