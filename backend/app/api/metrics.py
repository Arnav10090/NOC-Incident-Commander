# ABOUTME: Dashboard metrics endpoint aggregating alarm and storm statistics.
# ABOUTME: Computes alarm rates, affected devices, and storm durations.

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.alarm import AlarmModel, AlarmStormModel
from app.schemas.alarm import DashboardMetrics

router = APIRouter()


@router.get("/dashboard", response_model=DashboardMetrics)
async def get_dashboard_metrics(db: AsyncSession = Depends(get_db)):
    """Aggregate dashboard metrics from alarms and storms."""
    now = datetime.now(timezone.utc)

    # Active storms (no end_time)
    storms_result = await db.execute(
        select(func.count()).select_from(AlarmStormModel).where(
            AlarmStormModel.end_time.is_(None)
        )
    )
    active_storms = storms_result.scalar() or 0

    # Total active alarms (not cleared)
    alarms_result = await db.execute(
        select(func.count()).select_from(AlarmModel).where(
            AlarmModel.cleared == False
        )
    )
    total_alarms = alarms_result.scalar() or 0

    # Affected devices (distinct device_ids in active alarms)
    devices_result = await db.execute(
        select(func.count(distinct(AlarmModel.device_id))).where(
            AlarmModel.cleared == False
        )
    )
    affected_devices = devices_result.scalar() or 0

    # Alarm rate: alarms per minute in last 5 minutes
    five_min_ago = now - timedelta(minutes=5)
    rate_result = await db.execute(
        select(func.count()).select_from(AlarmModel).where(
            AlarmModel.timestamp >= five_min_ago
        )
    )
    recent_count = rate_result.scalar() or 0
    alarm_rate = round(recent_count / 5.0, 2)

    # Alarm rate history: 1-minute buckets for last 60 minutes
    alarm_rate_history = []
    for i in range(60, 0, -1):
        bucket_start = now - timedelta(minutes=i)
        bucket_end = now - timedelta(minutes=i - 1)
        bucket_result = await db.execute(
            select(func.count()).select_from(AlarmModel).where(
                AlarmModel.timestamp >= bucket_start,
                AlarmModel.timestamp < bucket_end,
            )
        )
        count = bucket_result.scalar() or 0
        alarm_rate_history.append({
            "timestamp": bucket_start.isoformat(),
            "rate": float(count),
        })

    # Mean duration of active storms
    active_storms_result = await db.execute(
        select(AlarmStormModel).where(AlarmStormModel.end_time.is_(None))
    )
    active_storm_rows = active_storms_result.scalars().all()
    if active_storm_rows:
        total_seconds = sum(
            (now - s.start_time).total_seconds() for s in active_storm_rows
        )
        mean_duration = int(total_seconds / len(active_storm_rows))
    else:
        mean_duration = 0

    return DashboardMetrics(
        active_storms=active_storms,
        total_alarms=total_alarms,
        affected_devices=affected_devices,
        alarm_rate=alarm_rate,
        alarm_rate_history=alarm_rate_history,
        mean_duration_seconds=mean_duration,
    )
