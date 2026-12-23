# ABOUTME: Retry logic when engineers don't answer, emergency contact escalation, and cancellation on resolve.
# ABOUTME: Schedules APScheduler one-off retry jobs; calls emergency contact after max retries exhausted.

import logging
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.escalation import (
    EngineerModel,
    EscalationCallModel,
    EscalationGroupModel,
)
from app.models.incident import IncidentModel
from app.schemas import EscalationCallStatus, EscalationGroupStatus, IncidentStatus
from app.services.escalation_notifier import generate_call_script, make_call

logger = logging.getLogger(__name__)

RESOLVED_STATUSES = {IncidentStatus.APPROVED.value, IncidentStatus.REJECTED.value}


async def schedule_retry(engineer_id, group_ids, attempt, config, scheduler=None, db=None):
    """Schedule the next retry call, or trigger emergency escalation if max retries reached.

    Returns the next attempt number on a normal retry, or -1 when emergency was triggered.
    """
    if attempt >= config.max_retries:
        if db is None:
            from app.database import async_session
            async with async_session() as db:
                return await _do_emergency(engineer_id, group_ids, config, db)
        return await _do_emergency(engineer_id, group_ids, config, db)

    next_attempt = attempt + 1

    if scheduler is not None:
        scheduler.add_job(
            retry_call,
            trigger="date",
            run_date=datetime.now(timezone.utc) + timedelta(minutes=config.retry_interval_min),
            args=[engineer_id, group_ids, next_attempt],
            id=f"retry_{engineer_id}_{next_attempt}",
        )
        logger.info("Scheduled retry %d for engineer %s at +%d min",
                     next_attempt, engineer_id, config.retry_interval_min)
    else:
        logger.info("No scheduler: retry %d for engineer %s would be scheduled",
                     next_attempt, engineer_id)

    return next_attempt


async def _do_emergency(engineer_id, group_ids, config, db):
    """Load engineer/groups from DB and run emergency_escalation."""
    result = await db.execute(
        select(EngineerModel).where(EngineerModel.id == engineer_id)
    )
    engineer = result.scalar_one_or_none()
    if engineer is None:
        logger.error("Engineer %s not found for emergency escalation", engineer_id)
        return -1

    engineer_dict = {
        "id": engineer.id,
        "name": engineer.name,
        "phone": engineer.phone,
        "email": engineer.email,
        "emergency_contact": engineer.emergency_contact,
    }

    groups_result = await db.execute(
        select(EscalationGroupModel).where(EscalationGroupModel.id.in_(group_ids))
    )
    groups = groups_result.scalars().all()
    groups_dict = [{
        "id": g.id,
        "severity": g.severity,
        "category": g.category,
        "device_count": len(g.device_ids),
    } for g in groups]

    await emergency_escalation(engineer_dict, groups_dict, config, db)
    return -1


async def retry_call(engineer_id, group_ids, attempt, db=None):
    """Execute a retry call attempt. Creates its own DB session when called by APScheduler."""
    if db is None:
        from app.database import async_session
        async with async_session() as db:
            return await _retry_call_impl(engineer_id, group_ids, attempt, db)
    return await _retry_call_impl(engineer_id, group_ids, attempt, db)


async def _retry_call_impl(engineer_id, group_ids, attempt, db):
    """Core retry logic: check resolution, then make the call."""
    groups_result = await db.execute(
        select(EscalationGroupModel).where(EscalationGroupModel.id.in_(group_ids))
    )
    groups = groups_result.scalars().all()

    if not groups:
        logger.warning("No groups found for retry: %s", group_ids)
        return None

    all_incident_ids = list({iid for g in groups for iid in g.incident_ids})

    if all_incident_ids:
        inc_result = await db.execute(
            select(IncidentModel).where(IncidentModel.id.in_(all_incident_ids))
        )
        incidents = inc_result.scalars().all()

        if incidents and all(i.status in RESOLVED_STATUSES for i in incidents):
            logger.info("All incidents resolved for groups %s — cancelling retry", group_ids)
            for g in groups:
                g.status = EscalationGroupStatus.RESOLVED.value
                g.updated_at = datetime.now(timezone.utc)
            await db.commit()
            return None

    eng_result = await db.execute(
        select(EngineerModel).where(EngineerModel.id == engineer_id)
    )
    engineer = eng_result.scalar_one_or_none()
    if engineer is None:
        logger.error("Engineer %s not found for retry call", engineer_id)
        return None

    groups_dict = [{
        "id": g.id,
        "severity": g.severity,
        "category": g.category,
        "device_count": len(g.device_ids),
    } for g in groups]

    script = generate_call_script(engineer.name, groups_dict)

    from app.config import settings
    callback_url = (
        f"{settings.escalation_base_url}/api/escalation/call-status"
        if settings.escalation_base_url else ""
    )

    call_sid = await make_call(engineer.phone, script, settings, callback_url)

    call_record = EscalationCallModel(
        id=uuid4().hex[:8],
        group_id=groups[0].id if groups else None,
        engineer_id=engineer_id,
        phone_number=engineer.phone,
        call_type="primary",
        attempt_number=attempt,
        twilio_call_sid=call_sid,
        status=EscalationCallStatus.INITIATED.value,
        initiated_at=datetime.now(timezone.utc),
    )
    db.add(call_record)
    await db.commit()

    return call_sid


async def emergency_escalation(engineer, groups, config, db):
    """Make ONE call to the emergency contact. Mark all groups as escalated regardless of outcome."""
    emergency_phone = engineer["emergency_contact"]
    name = engineer["name"]

    total_devices = sum(g.get("device_count", 0) for g in groups)
    top = groups[0] if groups else {}
    severity = top.get("severity", "unknown")
    category = top.get("category", "unknown")

    message = (
        f"Hello, this is NOC Incident Commander. "
        f"We were unable to reach {name}. "
        f"There is a {severity} {category} issue affecting "
        f"{total_devices} device{'s' if total_devices != 1 else ''}. "
        f"Details have been sent to their email. Thank you."
    )

    callback_url = (
        f"{config.escalation_base_url}/api/escalation/call-status"
        if config.escalation_base_url else ""
    )

    call_sid = await make_call(emergency_phone, message, config, callback_url)

    call_record = EscalationCallModel(
        id=uuid4().hex[:8],
        group_id=top.get("id"),
        engineer_id=engineer["id"],
        phone_number=emergency_phone,
        call_type="emergency",
        attempt_number=0,
        twilio_call_sid=call_sid,
        status=EscalationCallStatus.INITIATED.value,
        initiated_at=datetime.now(timezone.utc),
    )
    db.add(call_record)

    group_ids = [g["id"] for g in groups]
    if group_ids:
        grp_result = await db.execute(
            select(EscalationGroupModel).where(EscalationGroupModel.id.in_(group_ids))
        )
        for g in grp_result.scalars().all():
            g.status = EscalationGroupStatus.ESCALATED.value
            g.updated_at = datetime.now(timezone.utc)

    await db.commit()
    return call_sid


async def cancel_retries_for_incident(incident_id, db, scheduler=None):
    """Cancel pending retries when all incidents in a group are resolved.

    Safe to call even if escalation tables don't exist.
    """
    try:
        result = await db.execute(select(EscalationGroupModel))
        all_groups = result.scalars().all()

        target_groups = [g for g in all_groups if incident_id in (g.incident_ids or [])]

        for group in target_groups:
            inc_result = await db.execute(
                select(IncidentModel).where(IncidentModel.id.in_(group.incident_ids))
            )
            incidents = inc_result.scalars().all()

            if incidents and all(i.status in RESOLVED_STATUSES for i in incidents):
                group.status = EscalationGroupStatus.RESOLVED.value
                group.updated_at = datetime.now(timezone.utc)

                if scheduler is not None:
                    for attempt in range(1, 20):
                        try:
                            scheduler.remove_job(f"retry_{group.engineer_id}_{attempt}")
                        except Exception:
                            pass

                logger.info("Group %s resolved — retries cancelled", group.id)

        await db.commit()
    except Exception:
        logger.debug("Could not check escalation groups (tables may not exist)", exc_info=True)
