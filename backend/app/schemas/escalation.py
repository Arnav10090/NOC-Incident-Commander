# ABOUTME: Pydantic schemas for the escalation system API.
# ABOUTME: Covers engineers, shifts, groups, calls, config, and trigger responses.

from datetime import datetime, time

from pydantic import BaseModel, ConfigDict

from app.schemas import EscalationCallStatus, EscalationGroupStatus, ExpertiseCategory


class EngineerCreate(BaseModel):
    name: str
    phone: str
    email: str
    expertise: list[ExpertiseCategory]
    emergency_contact: str


class EngineerUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    email: str | None = None
    expertise: list[ExpertiseCategory] | None = None
    emergency_contact: str | None = None


class Engineer(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    phone: str
    email: str
    expertise: list[str]
    emergency_contact: str
    is_active: bool
    created_at: datetime


class ShiftCreate(BaseModel):
    engineer_id: str
    day_of_week: int
    start_time: time
    end_time: time


class ShiftUpdate(BaseModel):
    engineer_id: str | None = None
    day_of_week: int | None = None
    start_time: time | None = None
    end_time: time | None = None


class Shift(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    engineer_id: str
    day_of_week: int
    start_time: time
    end_time: time


class ShiftGapReport(BaseModel):
    valid: bool
    gaps: list[dict]


class EscalationGroup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    window_id: str
    incident_ids: list[str]
    device_ids: list[str]
    root_cause_id: str | None = None
    root_cause_type: str | None = None
    category: str
    severity: str
    engineer_id: str | None = None
    status: EscalationGroupStatus
    created_at: datetime
    updated_at: datetime


class EscalationCall(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    group_id: str | None = None
    engineer_id: str
    phone_number: str
    call_type: str
    attempt_number: int
    twilio_call_sid: str | None = None
    status: EscalationCallStatus
    initiated_at: datetime
    completed_at: datetime | None = None


class EscalationConfig(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    window_interval_min: int
    retry_interval_min: int
    max_retries: int
    is_enabled: bool
    last_window_at: datetime | None = None
    updated_at: datetime


class EscalationConfigUpdate(BaseModel):
    window_interval_min: int | None = None
    retry_interval_min: int | None = None
    max_retries: int | None = None
    is_enabled: bool | None = None


class EscalationTriggerResponse(BaseModel):
    window_id: str | None = None
    groups_created: int
    engineers_notified: int
    simulation: bool


class EscalationGroupDetail(BaseModel):
    group: EscalationGroup
    calls: list[EscalationCall]
