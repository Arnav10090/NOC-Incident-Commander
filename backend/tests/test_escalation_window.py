# ABOUTME: Tests for the escalation window orchestration, scheduler, and trigger/status endpoints.
# ABOUTME: Covers window skip/run/simulate, scheduler setup/reschedule, and the trigger/groups/calls API.

from datetime import datetime, time, timezone
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alarm import AlarmStormModel
from app.models.escalation import (
    EngineerModel,
    EscalationCallModel,
    EscalationConfigModel,
    EscalationGroupModel,
    ShiftModel,
)
from app.models.incident import CandidateModel, IncidentModel, TimelineEventModel
from app.models.topology import DeviceModel, LinkModel


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_config(db: AsyncSession, is_enabled=True, last_window_at=None):
    config = EscalationConfigModel(
        id="default",
        window_interval_min=5,
        retry_interval_min=3,
        max_retries=5,
        is_enabled=is_enabled,
        last_window_at=last_window_at,
        updated_at=datetime.now(timezone.utc),
    )
    db.add(config)
    return config


def _make_engineer(db: AsyncSession, eid="eng-1", name="Ravi",
                   expertise=None, phone="+911111111111"):
    eng = EngineerModel(
        id=eid,
        name=name,
        phone=phone,
        email=f"{name.lower()}@test.com",
        expertise=expertise or ["routing", "switching"],
        emergency_contact="+919999999999",
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )
    db.add(eng)
    return eng


def _make_shift_all_week(db: AsyncSession, engineer_id="eng-1"):
    for day in range(7):
        db.add(ShiftModel(
            id=f"shift-{engineer_id}-{day}",
            engineer_id=engineer_id,
            day_of_week=day,
            start_time=time(0, 0),
            end_time=time(23, 59),
        ))


def _make_topology(db: AsyncSession):
    for nid, ntype in [("CR-01", "router"), ("AGG-01", "switch"),
                        ("ACC-01", "switch"), ("SRV-01", "server")]:
        db.add(DeviceModel(
            id=nid, name=nid, type=ntype, status="healthy",
            x=0.0, y=0.0, metadata_={},
        ))
    db.add(LinkModel(
        id="link-cr01-agg01", source_id="CR-01", target_id="AGG-01",
        type="physical", status="up",
    ))
    db.add(LinkModel(
        id="link-agg01-acc01", source_id="AGG-01", target_id="ACC-01",
        type="physical", status="up",
    ))
    db.add(LinkModel(
        id="link-acc01-srv01", source_id="ACC-01", target_id="SRV-01",
        type="physical", status="up",
    ))


def _make_storm_and_incident(db: AsyncSession, storm_id="storm-1", incident_id="inc-1",
                              device_ids=None, rca_device="CR-01", rca_type="router",
                              confidence=0.87):
    device_ids = device_ids or ["CR-01", "AGG-01", "ACC-01", "SRV-01"]
    db.add(AlarmStormModel(
        id=storm_id,
        alarm_ids=["alarm-1"],
        device_ids=device_ids,
        start_time=datetime.now(timezone.utc),
    ))
    db.add(IncidentModel(
        id=incident_id,
        storm_id=storm_id,
        status="investigating",
        alarm_count=4,
        affected_device_count=len(device_ids),
        created_at=datetime.now(timezone.utc),
    ))
    db.add(CandidateModel(
        id=f"cand-{incident_id}",
        incident_id=incident_id,
        device_id=rca_device,
        device_name=rca_device,
        device_type=rca_type,
        rank=1,
        score=0.9,
        confidence=confidence,
        signals={"coverage": 1.0, "precision": 0.8},
    ))


# ===========================================================================
# Tests: _run_window (core logic)
# ===========================================================================


class TestRunWindow:

    @pytest.mark.asyncio
    async def test_no_config_returns_none(self, db_session):
        from app.services.escalation_window import _run_window

        result = await _run_window(db_session, simulate=False)
        assert result is None

    @pytest.mark.asyncio
    async def test_disabled_config_returns_none(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session, is_enabled=False)
        await db_session.commit()

        result = await _run_window(db_session, simulate=False)
        assert result is None

    @pytest.mark.asyncio
    async def test_no_incidents_skips(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        await db_session.commit()

        result = await _run_window(db_session, simulate=False)
        assert result is not None
        assert result["window_id"] is None
        assert result["groups_created"] == 0

    @pytest.mark.asyncio
    async def test_single_incident_creates_group(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        _make_shift_all_week(db_session)
        _make_storm_and_incident(db_session)
        await db_session.commit()

        result = await _run_window(db_session, simulate=True)

        assert result is not None
        assert result["groups_created"] == 1
        assert result["engineers_notified"] == 1
        assert result["simulation"] is True

        # Verify group was saved
        groups = (await db_session.execute(select(EscalationGroupModel))).scalars().all()
        assert len(groups) == 1
        assert groups[0].engineer_id == "eng-1"
        assert groups[0].status == "pending"
        assert "inc-1" in groups[0].incident_ids

    @pytest.mark.asyncio
    async def test_simulation_creates_completed_calls(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        _make_shift_all_week(db_session)
        _make_storm_and_incident(db_session)
        await db_session.commit()

        await _run_window(db_session, simulate=True)

        calls = (await db_session.execute(select(EscalationCallModel))).scalars().all()
        assert len(calls) == 1
        assert calls[0].status == "completed"
        assert calls[0].twilio_call_sid.startswith("sim_")

    @pytest.mark.asyncio
    async def test_timeline_events_logged(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        _make_shift_all_week(db_session)
        _make_storm_and_incident(db_session)
        await db_session.commit()

        await _run_window(db_session, simulate=True)

        events = (await db_session.execute(
            select(TimelineEventModel).where(TimelineEventModel.event_type == "escalation_assigned")
        )).scalars().all()
        assert len(events) == 1
        assert "Ravi" in events[0].description
        assert events[0].metadata_.get("simulation") is True

    @pytest.mark.asyncio
    async def test_last_window_at_updated(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        _make_shift_all_week(db_session)
        _make_storm_and_incident(db_session)
        await db_session.commit()

        before = datetime.now(timezone.utc)
        await _run_window(db_session, simulate=True)

        config = (await db_session.execute(
            select(EscalationConfigModel).where(EscalationConfigModel.id == "default")
        )).scalar_one()
        assert config.last_window_at is not None
        assert config.last_window_at >= before

    @pytest.mark.asyncio
    async def test_resolved_incidents_filtered(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        _make_shift_all_week(db_session)

        db_session.add(AlarmStormModel(
            id="storm-1", alarm_ids=["a1"], device_ids=["CR-01"],
            start_time=datetime.now(timezone.utc),
        ))
        db_session.add(IncidentModel(
            id="inc-resolved", storm_id="storm-1", status="approved",
            alarm_count=1, affected_device_count=1,
            created_at=datetime.now(timezone.utc),
            resolved_at=datetime.now(timezone.utc),
        ))
        await db_session.commit()

        result = await _run_window(db_session, simulate=True)
        assert result["groups_created"] == 0

    @pytest.mark.asyncio
    async def test_multiple_incidents_grouped_by_shared_rca(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        _make_shift_all_week(db_session)

        _make_storm_and_incident(db_session, storm_id="storm-1", incident_id="inc-1",
                                  device_ids=["CR-01", "AGG-01"],
                                  rca_device="CR-01", confidence=0.87)
        _make_storm_and_incident(db_session, storm_id="storm-2", incident_id="inc-2",
                                  device_ids=["ACC-01", "SRV-01"],
                                  rca_device="CR-01", confidence=0.72)
        await db_session.commit()

        result = await _run_window(db_session, simulate=True)

        assert result["groups_created"] == 1

        groups = (await db_session.execute(select(EscalationGroupModel))).scalars().all()
        assert len(groups) == 1
        assert sorted(groups[0].incident_ids) == ["inc-1", "inc-2"]

    @pytest.mark.asyncio
    async def test_no_engineers_on_shift_uses_fallback(self, db_session):
        from app.services.escalation_window import _run_window

        _make_config(db_session)
        _make_topology(db_session)
        _make_engineer(db_session)
        # No shifts created — nobody on shift
        _make_storm_and_incident(db_session)
        await db_session.commit()

        result = await _run_window(db_session, simulate=True)

        assert result["groups_created"] == 1
        assert result["engineers_notified"] == 1

        groups = (await db_session.execute(select(EscalationGroupModel))).scalars().all()
        assert groups[0].engineer_id == "eng-1"


# ===========================================================================
# Tests: Scheduler module
# ===========================================================================


class TestScheduler:
    @pytest.mark.asyncio
    async def test_setup_and_get(self):
        from types import SimpleNamespace

        from app.services.escalation_scheduler import get_scheduler, setup_scheduler

        config = SimpleNamespace(window_interval_min=5)
        scheduler = setup_scheduler(config)
        assert scheduler is not None
        assert get_scheduler() is scheduler

        job = scheduler.get_job("escalation_window")
        assert job is not None

    @pytest.mark.asyncio
    async def test_reschedule(self):
        from types import SimpleNamespace

        from app.services.escalation_scheduler import reschedule_window, setup_scheduler

        config = SimpleNamespace(window_interval_min=5)
        scheduler = setup_scheduler(config)
        scheduler.start()
        try:
            reschedule_window(10)
            job = scheduler.get_job("escalation_window")
            assert job is not None
        finally:
            scheduler.shutdown(wait=False)


# ===========================================================================
# Tests: API endpoints (trigger, groups, calls)
# ===========================================================================


class TestTriggerEndpoint:

    @pytest.mark.asyncio
    async def test_trigger_returns_response(self, client):
        """The trigger endpoint calls run_escalation_window which creates its own
        session. We mock it to avoid a production DB connection in tests."""
        mock_result = {
            "window_id": "win-abc",
            "groups_created": 2,
            "engineers_notified": 1,
            "simulation": True,
        }
        with patch(
            "app.services.escalation_window.run_escalation_window",
            new_callable=AsyncMock,
            return_value=mock_result,
        ):
            resp = await client.post("/api/escalation/trigger?simulate=true")
            assert resp.status_code == 200
            data = resp.json()
            assert data["groups_created"] == 2
            assert data["simulation"] is True

    @pytest.mark.asyncio
    async def test_trigger_none_result(self, client):
        with patch(
            "app.services.escalation_window.run_escalation_window",
            new_callable=AsyncMock,
            return_value=None,
        ):
            resp = await client.post("/api/escalation/trigger?simulate=true")
            assert resp.status_code == 200
            data = resp.json()
            assert data["groups_created"] == 0


class TestGroupsEndpoint:

    @pytest.mark.asyncio
    async def test_list_groups_empty(self, client):
        resp = await client.get("/api/escalation/groups")
        assert resp.status_code == 200
        assert resp.json() == []

    @pytest.mark.asyncio
    async def test_list_groups(self, client, db_session):
        now = datetime.now(timezone.utc)
        db_session.add(EscalationGroupModel(
            id="grp-1", window_id="win-1", incident_ids=["inc-1"],
            device_ids=["CR-01"], category="routing", severity="critical",
            engineer_id="eng-1", status="pending", created_at=now, updated_at=now,
        ))
        await db_session.commit()

        resp = await client.get("/api/escalation/groups")
        assert resp.status_code == 200
        groups = resp.json()
        assert len(groups) == 1
        assert groups[0]["id"] == "grp-1"
        assert groups[0]["engineer_id"] == "eng-1"

    @pytest.mark.asyncio
    async def test_get_group_detail(self, client, db_session):
        now = datetime.now(timezone.utc)
        db_session.add(EscalationGroupModel(
            id="grp-1", window_id="win-1", incident_ids=["inc-1"],
            device_ids=["CR-01"], category="routing", severity="critical",
            engineer_id="eng-1", status="pending", created_at=now, updated_at=now,
        ))
        db_session.add(EscalationCallModel(
            id="call-1", group_id="grp-1", engineer_id="eng-1",
            phone_number="+911111111111", call_type="primary",
            attempt_number=1, twilio_call_sid="sim_abc",
            status="completed", initiated_at=now, completed_at=now,
        ))
        await db_session.commit()

        resp = await client.get("/api/escalation/groups/grp-1")
        assert resp.status_code == 200
        data = resp.json()
        assert data["group"]["id"] == "grp-1"
        assert len(data["calls"]) == 1
        assert data["calls"][0]["status"] == "completed"

    @pytest.mark.asyncio
    async def test_get_group_not_found(self, client):
        resp = await client.get("/api/escalation/groups/nonexistent")
        assert resp.status_code == 404


class TestCallsEndpoint:

    @pytest.mark.asyncio
    async def test_list_calls_empty(self, client):
        resp = await client.get("/api/escalation/calls")
        assert resp.status_code == 200
        assert resp.json() == []

    @pytest.mark.asyncio
    async def test_list_calls(self, client, db_session):
        now = datetime.now(timezone.utc)
        db_session.add(EscalationCallModel(
            id="call-1", group_id="grp-1", engineer_id="eng-1",
            phone_number="+911111111111", call_type="primary",
            attempt_number=1, twilio_call_sid="sim_abc",
            status="completed", initiated_at=now, completed_at=now,
        ))
        await db_session.commit()

        resp = await client.get("/api/escalation/calls")
        assert resp.status_code == 200
        calls = resp.json()
        assert len(calls) == 1
        assert calls[0]["status"] == "completed"


class TestConfigReschedule:

    @pytest.mark.asyncio
    async def test_config_put_reschedules(self, client, db_session):
        _make_config(db_session)
        await db_session.commit()

        resp = await client.put(
            "/api/escalation/config",
            json={"window_interval_min": 10},
        )
        assert resp.status_code == 200
        assert resp.json()["window_interval_min"] == 10
