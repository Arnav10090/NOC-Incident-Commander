# ABOUTME: REST endpoints for incident lifecycle: create, list, get, approve, reject, escalate, timeline.
# ABOUTME: Creates incidents from alarm storms by running the RCA engine.

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.alarm import AlarmModel, AlarmStormModel
from app.models.incident import CandidateModel, IncidentModel, TimelineEventModel
from app.models.topology import DeviceModel, LinkModel
from app.schemas import IncidentStatus
from app.schemas.alarm import Alarm
from app.schemas.incident import Candidate, Incident, IncidentCreate, SignalScores, TimelineEvent
from app.schemas.topology import Device, Link, Topology
from app.services.rca_engine import analyze_storm
from app.services.topology_generator import schema_to_topology

router = APIRouter()


async def _load_topology_graph(db: AsyncSession):
    """Rebuild NetworkX graph from DB."""
    devices_result = await db.execute(select(DeviceModel))
    devices = devices_result.scalars().all()
    links_result = await db.execute(select(LinkModel))
    links = links_result.scalars().all()

    topo = Topology(
        devices=[
            Device(id=d.id, name=d.name, type=d.type, status=d.status,
                   x=d.x, y=d.y, metadata=d.metadata_ or {})
            for d in devices
        ],
        links=[
            Link(id=lk.id, source_id=lk.source_id, target_id=lk.target_id,
                 type=lk.type, status=lk.status)
            for lk in links
        ],
    )
    return schema_to_topology(topo)


def _add_timeline_event(db: AsyncSession, incident_id: str, event_type: str,
                        description: str, metadata: dict | None = None):
    db.add(TimelineEventModel(
        id=str(uuid.uuid4()),
        incident_id=incident_id,
        event_type=event_type,
        timestamp=datetime.now(timezone.utc),
        description=description,
        metadata_=metadata or {},
    ))


def _incident_from_db(incident: IncidentModel, candidates: list[CandidateModel]) -> Incident:
    cand_list = [
        Candidate(
            device_id=c.device_id, device_name=c.device_name,
            device_type=c.device_type, rank=c.rank, score=c.score,
            confidence=c.confidence, signals=SignalScores(**c.signals),
        )
        for c in sorted(candidates, key=lambda x: x.rank)
    ]
    top = cand_list[0] if cand_list else None
    return Incident(
        id=incident.id, storm_id=incident.storm_id, status=incident.status,
        candidates=cand_list, top_candidate=top,
        alarm_count=incident.alarm_count,
        affected_device_count=incident.affected_device_count,
        created_at=incident.created_at, resolved_at=incident.resolved_at,
    )


@router.post("/", response_model=Incident, status_code=201)
async def create_incident(body: IncidentCreate, db: AsyncSession = Depends(get_db)):
    """Create a new incident from an alarm storm. Runs the RCA engine."""
    result = await db.execute(
        select(AlarmStormModel).where(AlarmStormModel.id == body.storm_id)
    )
    storm = result.scalar_one_or_none()
    if storm is None:
        raise HTTPException(status_code=404, detail="Storm not found")

    alarm_rows = await db.execute(
        select(AlarmModel).where(AlarmModel.id.in_(storm.alarm_ids))
    )
    alarms = [
        Alarm(id=a.id, device_id=a.device_id, alarm_type=a.alarm_type,
              severity=a.severity, timestamp=a.timestamp, cleared=a.cleared,
              description=a.description)
        for a in alarm_rows.scalars().all()
    ]

    if not alarms:
        raise HTTPException(status_code=404, detail="No alarms found for storm")

    graph = await _load_topology_graph(db)
    incident_id = str(uuid.uuid4())

    _add_timeline_event(db, incident_id, "storm_detected",
                        f"Alarm storm {body.storm_id} with {len(alarms)} alarms")
    _add_timeline_event(db, incident_id, "analysis_started", "RCA engine started")

    candidates = analyze_storm(
        graph, alarms,
        maintenance_devices=body.maintenance_devices,
        recent_changes=body.recent_changes,
    )

    status = IncidentStatus.AWAITING_APPROVAL
    if candidates and candidates[0].confidence < 0.70:
        status = IncidentStatus.ESCALATED

    db.add(IncidentModel(
        id=incident_id,
        storm_id=body.storm_id,
        status=status.value,
        alarm_count=len(alarms),
        affected_device_count=len({a.device_id for a in alarms}),
        created_at=datetime.now(timezone.utc),
    ))

    for c in candidates:
        db.add(CandidateModel(
            id=str(uuid.uuid4()),
            incident_id=incident_id,
            device_id=c.device_id,
            device_name=c.device_name,
            device_type=c.device_type.value if hasattr(c.device_type, "value") else c.device_type,
            rank=c.rank,
            score=c.score,
            confidence=c.confidence,
            signals=c.signals.model_dump(),
        ))

    _add_timeline_event(db, incident_id, "analysis_complete",
                        f"RCA complete: {len(candidates)} candidates, "
                        f"top confidence={candidates[0].confidence:.2f}" if candidates else "No candidates")

    if status == IncidentStatus.ESCALATED:
        _add_timeline_event(db, incident_id, "escalated",
                            "Auto-escalated: confidence below 0.70 threshold")

    await db.commit()

    cands_result = await db.execute(
        select(CandidateModel).where(CandidateModel.incident_id == incident_id)
    )
    inc_result = await db.execute(
        select(IncidentModel).where(IncidentModel.id == incident_id)
    )
    return _incident_from_db(inc_result.scalar_one(), cands_result.scalars().all())


@router.get("/", response_model=list[Incident])
async def list_incidents(
    status: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """List incidents, optionally filtered by status."""
    query = select(IncidentModel)
    if status is not None:
        query = query.where(IncidentModel.status == status)
    query = query.order_by(IncidentModel.created_at.desc())

    result = await db.execute(query)
    incidents = result.scalars().all()

    out = []
    for inc in incidents:
        cands = await db.execute(
            select(CandidateModel).where(CandidateModel.incident_id == inc.id)
        )
        out.append(_incident_from_db(inc, cands.scalars().all()))
    return out


@router.get("/{incident_id}", response_model=Incident)
async def get_incident(incident_id: str, db: AsyncSession = Depends(get_db)):
    """Get a single incident by ID."""
    result = await db.execute(
        select(IncidentModel).where(IncidentModel.id == incident_id)
    )
    incident = result.scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    cands = await db.execute(
        select(CandidateModel).where(CandidateModel.incident_id == incident_id)
    )
    return _incident_from_db(incident, cands.scalars().all())


_TERMINAL_STATES = {IncidentStatus.APPROVED.value, IncidentStatus.REJECTED.value}


async def _transition(incident_id: str, new_status: IncidentStatus,
                      db: AsyncSession) -> Incident:
    result = await db.execute(
        select(IncidentModel).where(IncidentModel.id == incident_id)
    )
    incident = result.scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    if incident.status in _TERMINAL_STATES:
        raise HTTPException(
            status_code=409,
            detail=f"Incident is already {incident.status} and cannot be changed",
        )

    incident.status = new_status.value
    if new_status in (IncidentStatus.APPROVED, IncidentStatus.REJECTED):
        incident.resolved_at = datetime.now(timezone.utc)

    _add_timeline_event(db, incident_id, new_status.value,
                        f"Incident {new_status.value}")
    await db.commit()

    cands = await db.execute(
        select(CandidateModel).where(CandidateModel.incident_id == incident_id)
    )
    return _incident_from_db(incident, cands.scalars().all())


@router.post("/{incident_id}/approve", response_model=Incident)
async def approve_incident(incident_id: str, db: AsyncSession = Depends(get_db)):
    return await _transition(incident_id, IncidentStatus.APPROVED, db)


@router.post("/{incident_id}/reject", response_model=Incident)
async def reject_incident(incident_id: str, db: AsyncSession = Depends(get_db)):
    return await _transition(incident_id, IncidentStatus.REJECTED, db)


@router.post("/{incident_id}/escalate", response_model=Incident)
async def escalate_incident(incident_id: str, db: AsyncSession = Depends(get_db)):
    return await _transition(incident_id, IncidentStatus.ESCALATED, db)


@router.get("/{incident_id}/timeline", response_model=list[TimelineEvent])
async def get_timeline(incident_id: str, db: AsyncSession = Depends(get_db)):
    """Get the timeline events for an incident."""
    inc_result = await db.execute(
        select(IncidentModel).where(IncidentModel.id == incident_id)
    )
    if inc_result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    result = await db.execute(
        select(TimelineEventModel)
        .where(TimelineEventModel.incident_id == incident_id)
        .order_by(TimelineEventModel.timestamp)
    )
    events = result.scalars().all()
    return [
        TimelineEvent(
            id=e.id, incident_id=e.incident_id, event_type=e.event_type,
            timestamp=e.timestamp, description=e.description,
            metadata=e.metadata_,
        )
        for e in events
    ]
