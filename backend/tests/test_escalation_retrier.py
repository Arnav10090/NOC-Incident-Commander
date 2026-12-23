# ABOUTME: Tests for escalation retry logic, emergency contact calls, and resolution cancellation.
# ABOUTME: Covers schedule_retry, retry_call, emergency_escalation, and cancel_retries_for_incident.

from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.escalation import (
    EngineerModel,
    EscalationCallModel,
    EscalationGroupModel,
)
from app.models.incident import IncidentModel
from app.schemas import EscalationCallStatus, EscalationGroupStatus, IncidentStatus
from app.services.escalation_retrier import (
    cancel_retries_for_incident,
    emergency_escalation,
    retry_call,
    schedule_retry,
)


SIMULATION_CONFIG = SimpleNamespace(
    retry_interval_min=3,
    max_retries=5,
    sendgrid_api_key="",
    sendgrid_from_email="",
    twilio_account_sid="",
    twilio_auth_token="",
    twilio_phone_number="",
    elevenlabs_api_key="",
    elevenlabs_voice_id="",
    escalation_base_url="",
)


def _make_engineer(db, id="eng-ravi", name="Ravi Kumar", phone="+911111111111",
                   email="ravi@example.com", emergency="+919999999999"):
    eng = EngineerModel(
        id=id, name=name, phone=phone, email=email,
        expertise=["routing", "switching"],
        emergency_contact=emergency,
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )
    db.add(eng)
    return eng


def _make_group(db, id="grp-1", incident_ids=None, engineer_id="eng-ravi",
                status="pending", category="routing", severity="critical"):
    group = EscalationGroupModel(
        id=id,
        window_id="win-1",
        incident_ids=incident_ids or ["INC-001"],
        device_ids=["CR-01", "AGG-01"],
        root_cause_id="CR-01",
        root_cause_type="router",
        category=category,
        severity=severity,
        engineer_id=engineer_id,
        status=status,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )
    db.add(group)
    return group


def _make_incident(db, id="INC-001", status="investigating"):
    inc = IncidentModel(
        id=id,
        storm_id="storm-1",
        status=status,
        alarm_count=5,
        affected_device_count=3,
        created_at=datetime.now(timezone.utc),
    )
    db.add(inc)
    return inc


# ===========================================================================
# Tests: schedule_retry
# ===========================================================================


class TestScheduleRetry:
    @pytest.mark.asyncio
    async def test_retry_schedules_next_attempt(self, db_session: AsyncSession):
        """Attempt 1 of 5 with no scheduler: returns next attempt number (2)."""
        _make_engineer(db_session)
        _make_group(db_session)
        _make_incident(db_session)
        await db_session.commit()

        result = await schedule_retry(
            engineer_id="eng-ravi",
            group_ids=["grp-1"],
            attempt=1,
            config=SIMULATION_CONFIG,
            scheduler=None,
            db=db_session,
        )

        assert result == 2


# ===========================================================================
# Tests: max retries → emergency escalation
# ===========================================================================


class TestMaxRetries:
    @pytest.mark.asyncio
    async def test_max_retries_triggers_emergency(self, db_session: AsyncSession):
        """Attempt 5 of 5: triggers emergency call and marks groups 'escalated'."""
        _make_engineer(db_session)
        _make_group(db_session, id="grp-em-max", incident_ids=["INC-EM1"])
        _make_incident(db_session, id="INC-EM1", status="investigating")
        await db_session.commit()

        with patch("app.services.escalation_retrier.make_call", new_callable=AsyncMock) as mock_call:
            mock_call.return_value = "sim_emerg_001"

            result = await schedule_retry(
                engineer_id="eng-ravi",
                group_ids=["grp-em-max"],
                attempt=5,
                config=SIMULATION_CONFIG,
                scheduler=None,
                db=db_session,
            )

        assert result == -1

        calls = await db_session.execute(
            select(EscalationCallModel).where(EscalationCallModel.call_type == "emergency")
        )
        emergency_calls = calls.scalars().all()
        assert len(emergency_calls) == 1
        assert emergency_calls[0].phone_number == "+919999999999"
        assert emergency_calls[0].attempt_number == 0

        grp_result = await db_session.execute(
            select(EscalationGroupModel).where(EscalationGroupModel.id == "grp-em-max")
        )
        assert grp_result.scalar_one().status == EscalationGroupStatus.ESCALATED.value

    @pytest.mark.asyncio
    async def test_emergency_called_once_only(self, db_session: AsyncSession):
        """Emergency contact gets exactly 1 call attempt — no retries on the emergency call."""
        _make_engineer(db_session)
        _make_group(db_session, id="grp-once")
        await db_session.commit()

        engineer_dict = {
            "id": "eng-ravi", "name": "Ravi Kumar", "phone": "+911111111111",
            "email": "ravi@example.com", "emergency_contact": "+919999999999",
        }
        groups_dict = [{
            "id": "grp-once", "severity": "critical", "category": "routing",
            "device_count": 4,
        }]

        with patch("app.services.escalation_retrier.make_call", new_callable=AsyncMock) as mock_call:
            mock_call.return_value = "sim_emerg_002"
            await emergency_escalation(engineer_dict, groups_dict, SIMULATION_CONFIG, db_session)

        mock_call.assert_called_once()
        assert mock_call.call_args[0][0] == "+919999999999"

        calls = await db_session.execute(
            select(EscalationCallModel).where(EscalationCallModel.call_type == "emergency")
        )
        assert len(calls.scalars().all()) == 1


# ===========================================================================
# Tests: retry_call resolution checks
# ===========================================================================


class TestRetryResolutionCheck:
    @pytest.mark.asyncio
    async def test_all_incidents_resolved_cancels_retry(self, db_session: AsyncSession):
        """All incidents in group approved → retry_call skips the call and marks group resolved."""
        _make_engineer(db_session)
        _make_group(db_session, id="grp-res-1", incident_ids=["INC-RES-1"])
        _make_incident(db_session, id="INC-RES-1", status=IncidentStatus.APPROVED.value)
        await db_session.commit()

        with patch("app.services.escalation_retrier.make_call", new_callable=AsyncMock) as mock_call:
            await retry_call("eng-ravi", ["grp-res-1"], 2, db=db_session)

        mock_call.assert_not_called()

        grp = await db_session.execute(
            select(EscalationGroupModel).where(EscalationGroupModel.id == "grp-res-1")
        )
        assert grp.scalar_one().status == EscalationGroupStatus.RESOLVED.value

    @pytest.mark.asyncio
    async def test_partial_resolution_continues_retry(self, db_session: AsyncSession):
        """1 of 2 incidents resolved → retry_call still makes the call."""
        _make_engineer(db_session)
        _make_group(db_session, id="grp-part-1", incident_ids=["INC-P1", "INC-P2"])
        _make_incident(db_session, id="INC-P1", status=IncidentStatus.APPROVED.value)
        _make_incident(db_session, id="INC-P2", status=IncidentStatus.INVESTIGATING.value)
        await db_session.commit()

        with patch("app.services.escalation_retrier.make_call", new_callable=AsyncMock) as mock_call:
            mock_call.return_value = "sim_retry_001"
            await retry_call("eng-ravi", ["grp-part-1"], 2, db=db_session)

        mock_call.assert_called_once()

        calls = await db_session.execute(
            select(EscalationCallModel).where(
                EscalationCallModel.engineer_id == "eng-ravi",
                EscalationCallModel.attempt_number == 2,
            )
        )
        assert calls.scalar_one() is not None


# ===========================================================================
# Tests: cancel_retries_for_incident
# ===========================================================================


class TestCancelRetries:
    @pytest.mark.asyncio
    async def test_cancel_retries_on_approve(self, db_session: AsyncSession):
        """Approving the only incident in a group → group marked resolved."""
        _make_group(db_session, id="grp-can-1", incident_ids=["INC-C1"])
        _make_incident(db_session, id="INC-C1", status=IncidentStatus.APPROVED.value)
        await db_session.commit()

        await cancel_retries_for_incident("INC-C1", db_session)

        grp = await db_session.execute(
            select(EscalationGroupModel).where(EscalationGroupModel.id == "grp-can-1")
        )
        assert grp.scalar_one().status == EscalationGroupStatus.RESOLVED.value

    @pytest.mark.asyncio
    async def test_cancel_retries_only_when_all_resolved(self, db_session: AsyncSession):
        """Approving 1 of 2 incidents in a group → retries NOT cancelled."""
        _make_group(db_session, id="grp-can-2", incident_ids=["INC-C2", "INC-C3"])
        _make_incident(db_session, id="INC-C2", status=IncidentStatus.APPROVED.value)
        _make_incident(db_session, id="INC-C3", status=IncidentStatus.INVESTIGATING.value)
        await db_session.commit()

        await cancel_retries_for_incident("INC-C2", db_session)

        grp = await db_session.execute(
            select(EscalationGroupModel).where(EscalationGroupModel.id == "grp-can-2")
        )
        assert grp.scalar_one().status != EscalationGroupStatus.RESOLVED.value
