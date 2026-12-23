# ABOUTME: REST endpoints for engineer, shift, escalation config, and call-status webhook.
# ABOUTME: Covers CRUD operations, shift validation, and Twilio call-status callbacks.

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Form, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.escalation import (
    EngineerModel,
    EscalationCallModel,
    EscalationConfigModel,
    EscalationGroupModel,
    ShiftModel,
)
from app.schemas import EscalationCallStatus, EscalationGroupStatus
from app.schemas.escalation import (
    Engineer,
    EngineerCreate,
    EngineerUpdate,
    EscalationCall,
    EscalationConfig,
    EscalationConfigUpdate,
    EscalationGroup,
    EscalationGroupDetail,
    EscalationTriggerResponse,
    Shift,
    ShiftCreate,
    ShiftGapReport,
    ShiftUpdate,
)

logger = logging.getLogger(__name__)

router = APIRouter()

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MINUTES_PER_DAY = 1440


# --- Engineer endpoints ---


@router.post("/engineers", response_model=Engineer, status_code=201)
async def create_engineer(body: EngineerCreate, db: AsyncSession = Depends(get_db)):
    engineer = EngineerModel(
        id=uuid.uuid4().hex[:8],
        name=body.name,
        phone=body.phone,
        email=body.email,
        expertise=[e.value for e in body.expertise],
        emergency_contact=body.emergency_contact,
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )
    db.add(engineer)
    await db.commit()
    await db.refresh(engineer)
    return engineer


@router.get("/engineers", response_model=list[Engineer])
async def list_engineers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(EngineerModel).where(EngineerModel.is_active == True)  # noqa: E712
    )
    return result.scalars().all()


@router.get("/engineers/{engineer_id}", response_model=Engineer)
async def get_engineer(engineer_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(EngineerModel).where(EngineerModel.id == engineer_id)
    )
    engineer = result.scalar_one_or_none()
    if engineer is None:
        raise HTTPException(status_code=404, detail="Engineer not found")
    return engineer


@router.put("/engineers/{engineer_id}", response_model=Engineer)
async def update_engineer(
    engineer_id: str, body: EngineerUpdate, db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(EngineerModel).where(EngineerModel.id == engineer_id)
    )
    engineer = result.scalar_one_or_none()
    if engineer is None:
        raise HTTPException(status_code=404, detail="Engineer not found")

    if body.name is not None:
        engineer.name = body.name
    if body.phone is not None:
        engineer.phone = body.phone
    if body.email is not None:
        engineer.email = body.email
    if body.expertise is not None:
        engineer.expertise = [e.value for e in body.expertise]
    if body.emergency_contact is not None:
        engineer.emergency_contact = body.emergency_contact

    await db.commit()
    await db.refresh(engineer)
    return engineer


@router.delete("/engineers/{engineer_id}", response_model=Engineer)
async def delete_engineer(engineer_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(EngineerModel).where(EngineerModel.id == engineer_id)
    )
    engineer = result.scalar_one_or_none()
    if engineer is None:
        raise HTTPException(status_code=404, detail="Engineer not found")

    engineer.is_active = False
    await db.commit()
    await db.refresh(engineer)
    return engineer


# --- Shift endpoints ---


@router.post("/shifts", response_model=Shift, status_code=201)
async def create_shift(body: ShiftCreate, db: AsyncSession = Depends(get_db)):
    if body.start_time >= body.end_time:
        raise HTTPException(status_code=422, detail="start_time must be before end_time")

    shift = ShiftModel(
        id=uuid.uuid4().hex[:8],
        engineer_id=body.engineer_id,
        day_of_week=body.day_of_week,
        start_time=body.start_time,
        end_time=body.end_time,
    )
    db.add(shift)
    await db.commit()
    await db.refresh(shift)
    return shift


@router.get("/shifts", response_model=list[Shift])
async def list_shifts(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ShiftModel))
    return result.scalars().all()


@router.get("/shifts/current", response_model=list[Engineer])
async def get_current_shifts(db: AsyncSession = Depends(get_db)):
    now = datetime.now()
    current_dow = now.weekday()
    current_time = now.time()

    result = await db.execute(
        select(ShiftModel).where(
            ShiftModel.day_of_week == current_dow,
            ShiftModel.start_time <= current_time,
            ShiftModel.end_time > current_time,
        )
    )
    shifts = result.scalars().all()

    engineer_ids = list({s.engineer_id for s in shifts})
    if not engineer_ids:
        return []

    eng_result = await db.execute(
        select(EngineerModel).where(
            EngineerModel.id.in_(engineer_ids),
            EngineerModel.is_active == True,  # noqa: E712
        )
    )
    return eng_result.scalars().all()


@router.put("/shifts/{shift_id}", response_model=Shift)
async def update_shift(shift_id: str, body: ShiftUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ShiftModel).where(ShiftModel.id == shift_id)
    )
    shift = result.scalar_one_or_none()
    if shift is None:
        raise HTTPException(status_code=404, detail="Shift not found")

    if body.engineer_id is not None:
        shift.engineer_id = body.engineer_id
    if body.day_of_week is not None:
        shift.day_of_week = body.day_of_week
    if body.start_time is not None:
        shift.start_time = body.start_time
    if body.end_time is not None:
        shift.end_time = body.end_time

    if shift.start_time >= shift.end_time:
        raise HTTPException(status_code=422, detail="start_time must be before end_time")

    await db.commit()
    await db.refresh(shift)
    return shift


@router.delete("/shifts/{shift_id}")
async def delete_shift(shift_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ShiftModel).where(ShiftModel.id == shift_id)
    )
    shift = result.scalar_one_or_none()
    if shift is None:
        raise HTTPException(status_code=404, detail="Shift not found")

    await db.delete(shift)
    await db.commit()
    return {"detail": "Shift deleted"}


@router.post("/shifts/validate", response_model=ShiftGapReport)
async def validate_shifts(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ShiftModel))
    shifts = result.scalars().all()

    gaps = []

    for day in range(7):
        day_shifts = [s for s in shifts if s.day_of_week == day]
        if not day_shifts:
            gaps.append({"day": DAY_NAMES[day], "start": "00:00", "end": "24:00"})
            continue

        intervals = []
        for s in day_shifts:
            start_min = s.start_time.hour * 60 + s.start_time.minute
            end_min = s.end_time.hour * 60 + s.end_time.minute
            if end_min >= 1439:
                end_min = MINUTES_PER_DAY
            intervals.append((start_min, end_min))

        intervals.sort()
        merged = [intervals[0]]
        for start, end in intervals[1:]:
            if start <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], end))
            else:
                merged.append((start, end))

        if merged[0][0] > 0:
            gaps.append({
                "day": DAY_NAMES[day],
                "start": "00:00",
                "end": f"{merged[0][0] // 60:02d}:{merged[0][0] % 60:02d}",
            })
        for i in range(len(merged) - 1):
            gap_start = merged[i][1]
            gap_end = merged[i + 1][0]
            if gap_start < gap_end:
                gaps.append({
                    "day": DAY_NAMES[day],
                    "start": f"{gap_start // 60:02d}:{gap_start % 60:02d}",
                    "end": f"{gap_end // 60:02d}:{gap_end % 60:02d}",
                })
        if merged[-1][1] < MINUTES_PER_DAY:
            gaps.append({
                "day": DAY_NAMES[day],
                "start": f"{merged[-1][1] // 60:02d}:{merged[-1][1] % 60:02d}",
                "end": "24:00",
            })

    return ShiftGapReport(valid=len(gaps) == 0, gaps=gaps)


# --- Config endpoints ---


@router.get("/config", response_model=EscalationConfig)
async def get_config(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(EscalationConfigModel).where(EscalationConfigModel.id == "default")
    )
    config = result.scalar_one_or_none()
    if config is None:
        config = EscalationConfigModel(
            id="default",
            window_interval_min=5,
            retry_interval_min=3,
            max_retries=5,
            is_enabled=True,
            updated_at=datetime.now(timezone.utc),
        )
        db.add(config)
        await db.commit()
        await db.refresh(config)
    return config


@router.put("/config", response_model=EscalationConfig)
async def update_config(body: EscalationConfigUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(EscalationConfigModel).where(EscalationConfigModel.id == "default")
    )
    config = result.scalar_one_or_none()
    if config is None:
        raise HTTPException(status_code=404, detail="Config not found, GET /config first")

    if body.window_interval_min is not None:
        config.window_interval_min = body.window_interval_min
    if body.retry_interval_min is not None:
        config.retry_interval_min = body.retry_interval_min
    if body.max_retries is not None:
        config.max_retries = body.max_retries
    if body.is_enabled is not None:
        config.is_enabled = body.is_enabled
    config.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(config)

    if body.window_interval_min is not None:
        try:
            from app.services.escalation_scheduler import reschedule_window
            reschedule_window(config.window_interval_min)
        except Exception:
            logger.debug("Could not reschedule window", exc_info=True)

    return config


# --- Call-status webhook (called by Twilio) ---

TWILIO_STATUS_MAP = {
    "completed": EscalationCallStatus.COMPLETED.value,
    "no-answer": EscalationCallStatus.NO_ANSWER.value,
    "busy": EscalationCallStatus.BUSY.value,
    "failed": EscalationCallStatus.FAILED.value,
    "ringing": EscalationCallStatus.RINGING.value,
    "initiated": EscalationCallStatus.INITIATED.value,
}


@router.post("/call-status")
async def call_status_webhook(
    CallSid: str = Form(""),
    CallStatus: str = Form(""),
    db: AsyncSession = Depends(get_db),
):
    """Twilio calls this endpoint with status updates for each call."""
    if not CallSid:
        return Response(status_code=200)

    result = await db.execute(
        select(EscalationCallModel).where(EscalationCallModel.twilio_call_sid == CallSid)
    )
    call = result.scalar_one_or_none()
    if call is None:
        logger.warning("Webhook for unknown CallSid: %s", CallSid)
        return Response(status_code=200)

    mapped_status = TWILIO_STATUS_MAP.get(CallStatus, CallStatus)
    call.status = mapped_status

    if CallStatus == "completed":
        call.completed_at = datetime.now(timezone.utc)

        if call.group_id:
            grp_result = await db.execute(
                select(EscalationGroupModel).where(EscalationGroupModel.id == call.group_id)
            )
            group = grp_result.scalar_one_or_none()
            if group and group.status == EscalationGroupStatus.PENDING.value:
                group.status = EscalationGroupStatus.NOTIFIED.value
                group.updated_at = datetime.now(timezone.utc)

    elif CallStatus in ("no-answer", "busy", "failed"):
        call.completed_at = datetime.now(timezone.utc)

    await db.commit()

    if CallStatus in ("no-answer", "busy", "failed") and call.call_type == "primary":
        try:
            from app.services.escalation_retrier import schedule_retry

            config_result = await db.execute(
                select(EscalationConfigModel).where(EscalationConfigModel.id == "default")
            )
            esc_config = config_result.scalar_one_or_none()
            if esc_config:
                await schedule_retry(
                    call.engineer_id,
                    [call.group_id] if call.group_id else [],
                    call.attempt_number,
                    esc_config,
                    db=db,
                )
        except Exception:
            logger.exception("Failed to schedule retry for call %s", CallSid)

    logger.info("Call %s status → %s", CallSid, CallStatus)
    return Response(status_code=200)


# --- Trigger + status endpoints ---


@router.post("/trigger", response_model=EscalationTriggerResponse)
async def trigger_escalation(simulate: bool = Query(False)):
    """Manually trigger the escalation window (for demo or testing)."""
    from app.services.escalation_window import run_escalation_window

    result = await run_escalation_window(simulate=simulate)
    return result or {"window_id": None, "groups_created": 0, "engineers_notified": 0, "simulation": simulate}


@router.get("/groups", response_model=list[EscalationGroup])
async def list_groups(db: AsyncSession = Depends(get_db)):
    """List all escalation groups."""
    result = await db.execute(
        select(EscalationGroupModel).order_by(EscalationGroupModel.created_at.desc())
    )
    return result.scalars().all()


@router.get("/groups/{group_id}", response_model=EscalationGroupDetail)
async def get_group(group_id: str, db: AsyncSession = Depends(get_db)):
    """Get a single group with its call logs."""
    result = await db.execute(
        select(EscalationGroupModel).where(EscalationGroupModel.id == group_id)
    )
    group = result.scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=404, detail="Escalation group not found")

    calls_result = await db.execute(
        select(EscalationCallModel)
        .where(EscalationCallModel.group_id == group_id)
        .order_by(EscalationCallModel.initiated_at)
    )
    calls = calls_result.scalars().all()

    return EscalationGroupDetail(group=group, calls=calls)


@router.get("/calls", response_model=list[EscalationCall])
async def list_calls(db: AsyncSession = Depends(get_db)):
    """List all call logs."""
    result = await db.execute(
        select(EscalationCallModel).order_by(EscalationCallModel.initiated_at.desc())
    )
    return result.scalars().all()


@router.get("/audio/{audio_id}")
async def serve_audio(audio_id: str):
    """Serve cached TTS audio to Twilio. Twilio fetches this URL during the call."""
    from app.services.escalation_notifier import get_cached_audio
    audio = get_cached_audio(audio_id)
    if not audio:
        raise HTTPException(status_code=404, detail="Audio not found or expired")
    return Response(content=audio, media_type="audio/mpeg")
