# ABOUTME: REST endpoints for alarm ingestion, listing, clearing, and storm management.
# ABOUTME: Uses AlarmProcessor for dedup, flap detection, and storm detection.

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.alarm import AlarmModel, AlarmStormModel
from app.schemas import AlarmSeverity
from app.schemas.alarm import Alarm, AlarmCreate, AlarmStorm
from app.services.alarm_processor import alarm_processor

router = APIRouter()


@router.post("/", response_model=Alarm, status_code=201)
async def create_alarm(alarm_in: AlarmCreate, db: AsyncSession = Depends(get_db)):
    """Ingest a new alarm. Returns 200 with existing if deduped."""
    result = await alarm_processor.process_alarm(alarm_in, db)
    if result is None:
        # Deduped — find the existing alarm
        existing = await db.execute(
            select(AlarmModel).where(
                AlarmModel.device_id == alarm_in.device_id,
                AlarmModel.alarm_type == alarm_in.alarm_type,
                AlarmModel.cleared == False,
            ).order_by(AlarmModel.timestamp.desc())
        )
        alarm = existing.scalars().first()
        if alarm:
            from starlette.responses import JSONResponse
            return JSONResponse(
                status_code=200,
                content=Alarm(
                    id=alarm.id, device_id=alarm.device_id,
                    alarm_type=alarm.alarm_type, severity=alarm.severity,
                    timestamp=alarm.timestamp, cleared=alarm.cleared,
                    description=alarm.description,
                ).model_dump(mode="json"),
            )
        raise HTTPException(status_code=409, detail="Alarm suppressed (flapping)")

    await db.commit()

    # Check for storm after each alarm
    await alarm_processor.detect_storm(db)
    await db.commit()

    return result


@router.get("/", response_model=list[Alarm])
async def list_alarms(
    severity: AlarmSeverity | None = None,
    device_id: str | None = None,
    cleared: bool | None = None,
    db: AsyncSession = Depends(get_db),
):
    """List alarms with optional filters."""
    query = select(AlarmModel)
    if severity is not None:
        query = query.where(AlarmModel.severity == severity.value)
    if device_id is not None:
        query = query.where(AlarmModel.device_id == device_id)
    if cleared is not None:
        query = query.where(AlarmModel.cleared == cleared)
    query = query.order_by(AlarmModel.timestamp.desc())

    result = await db.execute(query)
    alarms = result.scalars().all()
    return [
        Alarm(
            id=a.id, device_id=a.device_id, alarm_type=a.alarm_type,
            severity=a.severity, timestamp=a.timestamp, cleared=a.cleared,
            description=a.description,
        )
        for a in alarms
    ]


@router.post("/{alarm_id}/clear", response_model=Alarm)
async def clear_alarm(alarm_id: str, db: AsyncSession = Depends(get_db)):
    """Mark an alarm as cleared."""
    result = await db.execute(
        select(AlarmModel).where(AlarmModel.id == alarm_id)
    )
    alarm = result.scalar_one_or_none()
    if alarm is None:
        raise HTTPException(status_code=404, detail="Alarm not found")

    alarm.cleared = True
    await db.commit()

    await alarm_processor.broadcast_clear(alarm_id)
    alarm_processor.record_flap(alarm.device_id, alarm.alarm_type)

    return Alarm(
        id=alarm.id, device_id=alarm.device_id, alarm_type=alarm.alarm_type,
        severity=alarm.severity, timestamp=alarm.timestamp, cleared=alarm.cleared,
        description=alarm.description,
    )


@router.get("/storms", response_model=list[AlarmStorm])
async def list_storms(db: AsyncSession = Depends(get_db)):
    """List all alarm storms."""
    result = await db.execute(
        select(AlarmStormModel).order_by(AlarmStormModel.start_time.desc())
    )
    storms = result.scalars().all()
    return [
        AlarmStorm(
            id=s.id, alarm_ids=s.alarm_ids, device_ids=s.device_ids,
            start_time=s.start_time, end_time=s.end_time,
        )
        for s in storms
    ]


@router.get("/storms/{storm_id}", response_model=AlarmStorm)
async def get_storm(storm_id: str, db: AsyncSession = Depends(get_db)):
    """Get a single storm. 404 if not found."""
    result = await db.execute(
        select(AlarmStormModel).where(AlarmStormModel.id == storm_id)
    )
    storm = result.scalar_one_or_none()
    if storm is None:
        raise HTTPException(status_code=404, detail="Storm not found")
    return AlarmStorm(
        id=storm.id, alarm_ids=storm.alarm_ids, device_ids=storm.device_ids,
        start_time=storm.start_time, end_time=storm.end_time,
    )
