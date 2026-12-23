# ABOUTME: Main escalation window orchestration called by APScheduler every N minutes.
# ABOUTME: Collects incidents, groups them, assigns to engineers, notifies, and logs timeline events.

import logging
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session
from app.models.alarm import AlarmStormModel
from app.models.escalation import (
    EngineerModel,
    EscalationCallModel,
    EscalationConfigModel,
    EscalationGroupModel,
    ShiftModel,
)
from app.models.incident import CandidateModel, IncidentModel, TimelineEventModel
from app.schemas import EscalationCallStatus, EscalationGroupStatus
from app.services.escalation_assigner import assign_groups, get_on_shift_engineers
from app.services.escalation_grouper import cooldown_check, filter_resolved, group_incidents
from app.services.escalation_notifier import notify_engineer
from app.services.topology_generator import load_topology_graph

logger = logging.getLogger(__name__)


async def run_escalation_window(simulate: bool = False):
    """Main escalation process -- called by APScheduler every N minutes."""
    async with async_session() as db:
        return await _run_window(db, simulate)


async def _run_window(db: AsyncSession, simulate: bool) -> dict | None:
    """Core window logic, separated for testability with an injected session."""
    # Step 1: Load config
    config_result = await db.execute(
        select(EscalationConfigModel).where(EscalationConfigModel.id == "default")
    )
    config = config_result.scalar_one_or_none()
    if not config or not config.is_enabled:
        logger.info("Escalation disabled or no config — skipping window")
        return None

    # Step 2: Collect new incidents since last window
    cutoff = config.last_window_at or datetime.min.replace(tzinfo=timezone.utc)
    result = await db.execute(
        select(IncidentModel)
        .where(IncidentModel.created_at > cutoff)
        .where(IncidentModel.status.notin_(["approved", "rejected"]))
    )
    incidents = result.scalars().all()

    if not incidents:
        logger.info("No new incidents — window skipped")
        return {"window_id": None, "groups_created": 0, "engineers_notified": 0, "simulation": simulate}

    # Step 3: Batch-load storms and candidates with IN queries
    incident_ids = [inc.id for inc in incidents]
    storm_ids = list({inc.storm_id for inc in incidents})

    storms_result = await db.execute(
        select(AlarmStormModel).where(AlarmStormModel.id.in_(storm_ids))
    )
    storms = storms_result.scalars().all()

    candidates_result = await db.execute(
        select(CandidateModel).where(CandidateModel.incident_id.in_(incident_ids))
    )
    candidates = candidates_result.scalars().all()

    # Build lookup maps
    storm_map = {s.id: {"device_ids": s.device_ids} for s in storms}

    candidate_map: dict[str, dict] = {}
    for c in candidates:
        if c.incident_id not in candidate_map or c.confidence > candidate_map[c.incident_id]["confidence"]:
            candidate_map[c.incident_id] = {
                "device_id": c.device_id,
                "device_type": c.device_type,
                "confidence": c.confidence,
            }

    # Filter resolved incidents
    incident_dicts = [
        {"id": i.id, "status": i.status, "storm_id": i.storm_id, "severity": "warning"}
        for i in incidents
    ]
    incident_dicts = filter_resolved(incident_dicts)

    if not incident_dicts:
        logger.info("All incidents filtered (resolved) — window skipped")
        return {"window_id": None, "groups_created": 0, "engineers_notified": 0, "simulation": simulate}

    # Step 4: Cooldown check against active groups
    active_groups_result = await db.execute(
        select(EscalationGroupModel).where(
            EscalationGroupModel.status.notin_([EscalationGroupStatus.RESOLVED.value])
        )
    )
    active_group_rows = active_groups_result.scalars().all()
    active_group_dicts = [
        {
            "id": g.id,
            "incident_ids": list(g.incident_ids),
            "device_ids": list(g.device_ids),
            "root_cause_id": g.root_cause_id,
            "engineer_id": g.engineer_id,
        }
        for g in active_group_rows
    ]

    added, remaining = cooldown_check(incident_dicts, active_group_dicts, storm_map, candidate_map)

    # Persist cooldown additions (Postgres ARRAY mutation: full replacement)
    if added:
        group_lookup = {g.id: g for g in active_group_rows}
        for ag in active_group_dicts:
            db_group = group_lookup.get(ag["id"])
            if db_group:
                db_group.incident_ids = list(ag["incident_ids"])
                db_group.device_ids = list(ag["device_ids"])
                db_group.updated_at = datetime.now(timezone.utc)

        logger.info("Cooldown check: %d incident(s) added to existing groups", len(added))

    # Step 5: Group remaining incidents
    if remaining:
        topology = await load_topology_graph(db)
        new_groups = group_incidents(remaining, storm_map, candidate_map, topology)
    else:
        new_groups = []

    if not new_groups and not added:
        logger.info("No groups formed — window skipped")
        return {"window_id": None, "groups_created": 0, "engineers_notified": 0, "simulation": simulate}

    # Step 6: Assign to on-shift engineers
    engineers_result = await db.execute(
        select(EngineerModel).where(EngineerModel.is_active == True)  # noqa: E712
    )
    all_engineers = engineers_result.scalars().all()

    shifts_result = await db.execute(select(ShiftModel))
    all_shifts = shifts_result.scalars().all()

    engineer_dicts = [
        {"id": e.id, "name": e.name, "phone": e.phone, "email": e.email,
         "expertise": list(e.expertise), "emergency_contact": e.emergency_contact}
        for e in all_engineers
    ]
    shift_dicts = [
        {"engineer_id": s.engineer_id, "day_of_week": s.day_of_week,
         "start_time": s.start_time, "end_time": s.end_time}
        for s in all_shifts
    ]

    now = datetime.now(timezone.utc)
    on_shift = get_on_shift_engineers(engineer_dicts, shift_dicts, now)

    if not on_shift:
        logger.warning("No engineers on shift — falling back to all active engineers")
        on_shift = engineer_dicts

    # Build device_type_map from topology for the assigner
    try:
        if not remaining:
            topology = await load_topology_graph(db)
        device_type_map = {
            node_id: str(attrs.get("type", ""))
            for node_id, attrs in topology.nodes(data=True)
        }
    except Exception:
        device_type_map = {}

    # Compute active group counts per engineer
    active_counts: dict[str, int] = {}
    for g in active_group_rows:
        if g.engineer_id:
            active_counts[g.engineer_id] = active_counts.get(g.engineer_id, 0) + 1

    # Assign IDs to new groups before passing to assigner
    window_id = uuid4().hex[:8]
    for group_data in new_groups:
        group_data["id"] = uuid4().hex[:8]

    assignments = assign_groups(new_groups, on_shift, active_counts, device_type_map)

    # Step 7: Save EscalationGroupModel rows
    for group_data in new_groups:
        engineer_id = assignments.get(group_data["id"])
        model = EscalationGroupModel(
            id=group_data["id"],
            window_id=window_id,
            incident_ids=group_data["incident_ids"],
            device_ids=group_data["device_ids"],
            root_cause_id=group_data.get("root_cause_id"),
            root_cause_type=group_data.get("root_cause_type"),
            category=group_data.get("category", "infrastructure"),
            severity=group_data.get("severity", "warning"),
            engineer_id=engineer_id,
            status=EscalationGroupStatus.PENDING.value,
            created_at=now,
            updated_at=now,
        )
        db.add(model)

    # Step 8: Notify each engineer (one call + one email per engineer)
    engineer_groups: dict[str, list[dict]] = {}
    for group_data in new_groups:
        eid = assignments.get(group_data["id"])
        if eid:
            enriched = {
                **group_data,
                "device_count": len(group_data.get("device_ids", [])),
            }
            engineer_groups.setdefault(eid, []).append(enriched)

    engineer_lookup = {e["id"]: e for e in engineer_dicts}
    from app.config import settings

    engineers_notified = 0
    for eid, groups in engineer_groups.items():
        engineer = engineer_lookup.get(eid)
        if not engineer:
            continue

        if simulate:
            logger.info(
                "SIMULATION: Would notify %s with %d group(s)",
                engineer["name"], len(groups),
            )
            # In simulation, create a completed call record directly
            for g in groups:
                call_id = uuid4().hex[:8]
                db.add(EscalationCallModel(
                    id=call_id,
                    group_id=g["id"],
                    engineer_id=eid,
                    phone_number=engineer["phone"],
                    call_type="primary",
                    attempt_number=1,
                    twilio_call_sid=f"sim_{uuid4().hex[:8]}",
                    status=EscalationCallStatus.COMPLETED.value,
                    initiated_at=now,
                    completed_at=now,
                ))
            engineers_notified += 1
        else:
            await notify_engineer(engineer, groups, settings, db)
            engineers_notified += 1

    # Step 9: Log timeline events per incident
    for inc in incidents:
        # Find which group this incident ended up in
        group_id = None
        assigned_engineer = None
        for group_data in new_groups:
            if inc.id in group_data.get("incident_ids", []):
                group_id = group_data["id"]
                eid = assignments.get(group_id)
                assigned_engineer = engineer_lookup.get(eid, {}).get("name", eid)
                break

        if not group_id:
            # Check cooldown additions
            for ag in active_group_dicts:
                if inc.id in ag.get("incident_ids", []):
                    group_id = ag["id"]
                    eid = ag.get("engineer_id")
                    assigned_engineer = engineer_lookup.get(eid, {}).get("name", eid) if eid else "unknown"
                    break

        if group_id:
            description = f"Escalated to {assigned_engineer} in group {group_id}"
            db.add(TimelineEventModel(
                id=uuid4().hex[:8],
                incident_id=inc.id,
                event_type="escalation_assigned",
                timestamp=now,
                description=description,
                metadata_={"group_id": group_id, "window_id": window_id, "simulation": simulate},
            ))

    # Step 10: Update last_window_at
    config.last_window_at = now
    await db.commit()

    # Step 11: Broadcast via WebSocket
    try:
        from app.services.alarm_processor import alarm_processor
        msg = {
            "type": "escalation_update",
            "data": {
                "window_id": window_id,
                "groups_created": len(new_groups),
                "engineers_notified": engineers_notified,
                "simulation": simulate,
            },
        }
        dead = []
        for ws in alarm_processor.ws_alarm_connections:
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            alarm_processor.ws_alarm_connections.remove(ws)
    except Exception:
        logger.debug("WebSocket broadcast skipped", exc_info=True)

    logger.info(
        "Window %s complete: %d group(s) created, %d engineer(s) notified, simulate=%s",
        window_id, len(new_groups), engineers_notified, simulate,
    )

    return {
        "window_id": window_id,
        "groups_created": len(new_groups),
        "engineers_notified": engineers_notified,
        "simulation": simulate,
    }
