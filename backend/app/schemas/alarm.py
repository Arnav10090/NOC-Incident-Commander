# ABOUTME: Pydantic schemas for alarms, alarm storms, and dashboard metrics.
# ABOUTME: Includes AlarmCreate for ingestion and DashboardMetrics for aggregated stats.

from datetime import datetime

from pydantic import BaseModel

from app.schemas import AlarmSeverity


class Alarm(BaseModel):
    id: str
    device_id: str
    alarm_type: str
    severity: AlarmSeverity
    timestamp: datetime
    cleared: bool = False
    description: str = ""


class AlarmCreate(BaseModel):
    device_id: str
    alarm_type: str
    severity: AlarmSeverity
    description: str = ""


class AlarmStorm(BaseModel):
    id: str
    alarm_ids: list[str]
    device_ids: list[str]
    start_time: datetime
    end_time: datetime | None = None


class DashboardMetrics(BaseModel):
    active_storms: int
    total_alarms: int
    affected_devices: int
    alarm_rate: float
    alarm_rate_history: list[dict]
    mean_duration_seconds: int
