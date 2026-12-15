# ABOUTME: REST endpoints for the AI Copilot: explain, severity, ticket, runbooks, and chat.
# ABOUTME: Orchestrates the LLM workflow and returns validated responses.

import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.alarm import AlarmModel, AlarmStormModel
from app.models.copilot import ExplanationModel, TicketDraftModel
from app.models.incident import CandidateModel, IncidentModel
from app.models.topology import DeviceModel, LinkModel
from app.schemas.copilot import (
    ChatMessage,
    ChatResponse,
    Explanation,
    RunbookMatch,
    SeverityAssessment,
    TicketDraft,
)
from app.schemas.incident import SignalScores
from app.services.llm_workflow import (
    assess_severity,
    chat_followup,
    draft_ticket,
    generate_explanation,
    make_initial_state,
    retrieve_runbooks_step,
)
from app.services.runbook_retriever import RunbookRetriever

router = APIRouter()

_retriever = RunbookRetriever()

import os as _os

_RUNBOOKS_DIR = _os.path.join(_os.path.dirname(__file__), "..", "..", "runbooks")
if _os.path.isdir(_RUNBOOKS_DIR):
    _retriever.load_runbooks(_RUNBOOKS_DIR)


class _ChatMessageValidated(ChatMessage):
    @field_validator("message")
    @classmethod
    def message_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("message must not be empty")
        return v


async def _load_incident_context(
    incident_id: str, db: AsyncSession
) -> tuple[dict, list[dict], list[dict], dict]:
    """Load incident, candidates, alarms, and topology for the workflow."""
    inc_result = await db.execute(
        select(IncidentModel).where(IncidentModel.id == incident_id)
    )
    incident = inc_result.scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    cands_result = await db.execute(
        select(CandidateModel).where(CandidateModel.incident_id == incident_id)
    )
    candidates_db = sorted(cands_result.scalars().all(), key=lambda c: c.rank)
    candidates = [
        {
            "device_id": c.device_id,
            "device_name": c.device_name,
            "device_type": c.device_type,
            "rank": c.rank,
            "score": c.score,
            "confidence": c.confidence,
            "signals": c.signals,
        }
        for c in candidates_db
    ]

    storm_result = await db.execute(
        select(AlarmStormModel).where(AlarmStormModel.id == incident.storm_id)
    )
    storm = storm_result.scalar_one_or_none()
    alarm_ids = storm.alarm_ids if storm else []
    alarms_result = await db.execute(
        select(AlarmModel).where(AlarmModel.id.in_(alarm_ids))
    )
    alarms = [
        {
            "id": a.id,
            "device_id": a.device_id,
            "alarm_type": a.alarm_type,
            "severity": a.severity,
            "description": a.description,
        }
        for a in alarms_result.scalars().all()
    ]

    devices_result = await db.execute(select(DeviceModel))
    links_result = await db.execute(select(LinkModel))
    topology = {
        "devices": [
            {"id": d.id, "name": d.name, "type": d.type, "status": d.status}
            for d in devices_result.scalars().all()
        ],
        "links": [
            {"id": lk.id, "source_id": lk.source_id, "target_id": lk.target_id,
             "type": lk.type, "status": lk.status}
            for lk in links_result.scalars().all()
        ],
    }

    top_candidate = candidates[0] if candidates else None
    incident_dict = {
        "id": incident.id,
        "storm_id": incident.storm_id,
        "status": incident.status,
        "alarm_count": incident.alarm_count,
        "affected_device_count": incident.affected_device_count,
        "candidates": candidates,
        "top_candidate": top_candidate,
    }

    return incident_dict, candidates, alarms, topology


@router.post("/explain/{incident_id}", response_model=Explanation)
async def explain(incident_id: str, db: AsyncSession = Depends(get_db)):
    """Generate AI explanation for the incident's root-cause analysis."""
    start = time.monotonic()
    incident_dict, candidates, alarms, topology = await _load_incident_context(incident_id, db)

    state = make_initial_state(
        incident_id=incident_id,
        incident=incident_dict,
        alarms=alarms,
        topology_subgraph=topology,
    )
    state = await generate_explanation(state)

    latency_ms = int((time.monotonic() - start) * 1000)
    model = state.get("explanation_model", "mock")

    device_ids_in_topo = [d["id"] for d in topology.get("devices", [])]
    sources = [f"topology:{d}" for d in device_ids_in_topo[:5]]

    db.add(ExplanationModel(
        incident_id=incident_id,
        text=state["explanation"] or "",
        sources=sources,
        model=model,
        latency_ms=latency_ms,
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    return Explanation(
        incident_id=incident_id,
        text=state["explanation"] or "",
        sources=sources,
        model=model,
        latency_ms=latency_ms,
    )


@router.post("/severity/{incident_id}", response_model=SeverityAssessment)
async def severity(incident_id: str, db: AsyncSession = Depends(get_db)):
    """AI severity assessment for the incident."""
    incident_dict, candidates, alarms, topology = await _load_incident_context(incident_id, db)

    state = make_initial_state(
        incident_id=incident_id,
        incident=incident_dict,
        alarms=alarms,
        topology_subgraph=topology,
    )
    state = await generate_explanation(state)
    state = await assess_severity(state)

    sev = state["severity"]
    return SeverityAssessment(
        incident_id=incident_id,
        severity=sev["severity"],
        reasoning=sev["reasoning"],
        model=sev["model"],
    )


@router.post("/ticket/{incident_id}", response_model=TicketDraft)
async def ticket(incident_id: str, db: AsyncSession = Depends(get_db)):
    """Generate ServiceNow ticket draft."""
    incident_dict, candidates, alarms, topology = await _load_incident_context(incident_id, db)

    state = make_initial_state(
        incident_id=incident_id,
        incident=incident_dict,
        alarms=alarms,
        topology_subgraph=topology,
    )
    state = await generate_explanation(state)
    state = await assess_severity(state)
    state = await draft_ticket(state)

    t = state["ticket"]

    db.add(TicketDraftModel(
        incident_id=incident_id,
        title=t["title"],
        description=t["description"],
        impact=t["impact"],
        urgency=t["urgency"],
        affected_cis=t["affected_cis"],
        recommended_actions=t["recommended_actions"],
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    return TicketDraft(
        title=t["title"],
        description=t["description"],
        impact=t["impact"],
        urgency=t["urgency"],
        affected_cis=t["affected_cis"],
        recommended_actions=t["recommended_actions"],
    )


@router.get("/runbooks", response_model=list[RunbookMatch])
async def get_runbooks(
    device_type: str = Query(...),
    fault_type: str = Query(...),
):
    """Retrieve relevant runbooks via keyword similarity search."""
    matches = _retriever.search(device_type=device_type, fault_type=fault_type)
    return matches


@router.post("/chat/{incident_id}", response_model=ChatResponse)
async def chat(
    incident_id: str,
    body: _ChatMessageValidated,
    db: AsyncSession = Depends(get_db),
):
    """Follow-up Q&A about the incident."""
    incident_dict, candidates, alarms, topology = await _load_incident_context(incident_id, db)

    response_text, model, latency_ms = await chat_followup(
        incident_id=incident_id,
        incident=incident_dict,
        alarms=alarms,
        candidates=candidates,
        message=body.message,
    )

    return ChatResponse(
        incident_id=incident_id,
        message=response_text,
        model=model,
        latency_ms=latency_ms,
    )
