# ABOUTME: WebSocket endpoints for real-time alarm and metrics streaming.
# ABOUTME: Clients connect to /api/ws/alarms for alarm events and /api/ws/metrics for dashboard updates.

import asyncio
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.websockets import WebSocket, WebSocketDisconnect

from app.database import get_db
from app.models.alarm import AlarmModel, AlarmStormModel
from app.schemas.alarm import DashboardMetrics
from app.services.alarm_processor import alarm_processor

router = APIRouter()


@router.websocket("/alarms")
async def ws_alarms(websocket: WebSocket):
    """Stream alarm events to connected clients."""
    await websocket.accept()
    alarm_processor.ws_alarm_connections.append(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        if websocket in alarm_processor.ws_alarm_connections:
            alarm_processor.ws_alarm_connections.remove(websocket)


@router.websocket("/metrics")
async def ws_metrics(websocket: WebSocket):
    """Stream dashboard metrics every 5 seconds."""
    await websocket.accept()
    alarm_processor.ws_metrics_connections.append(websocket)
    try:
        while True:
            metrics = await _compute_metrics()
            await websocket.send_json({
                "type": "metrics_update",
                "data": metrics.model_dump(mode="json"),
            })
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        pass
    finally:
        if websocket in alarm_processor.ws_metrics_connections:
            alarm_processor.ws_metrics_connections.remove(websocket)


async def _compute_metrics() -> DashboardMetrics:
    """Compute current dashboard metrics using a fresh DB session."""
    from app.database import async_session

    async with async_session() as db:
        now = datetime.now(timezone.utc)

        storms_result = await db.execute(
            select(func.count()).select_from(AlarmStormModel).where(
                AlarmStormModel.end_time.is_(None)
            )
        )
        active_storms = storms_result.scalar() or 0

        alarms_result = await db.execute(
            select(func.count()).select_from(AlarmModel).where(
                AlarmModel.cleared == False
            )
        )
        total_alarms = alarms_result.scalar() or 0

        devices_result = await db.execute(
            select(func.count(distinct(AlarmModel.device_id))).where(
                AlarmModel.cleared == False
            )
        )
        affected_devices = devices_result.scalar() or 0

        five_min_ago = now - timedelta(minutes=5)
        rate_result = await db.execute(
            select(func.count()).select_from(AlarmModel).where(
                AlarmModel.timestamp >= five_min_ago
            )
        )
        recent_count = rate_result.scalar() or 0
        alarm_rate = round(recent_count / 5.0, 2)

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

        return DashboardMetrics(
            active_storms=active_storms,
            total_alarms=total_alarms,
            affected_devices=affected_devices,
            alarm_rate=alarm_rate,
            alarm_rate_history=alarm_rate_history,
            mean_duration_seconds=mean_duration,
        )
