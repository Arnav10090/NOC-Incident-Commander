# ABOUTME: Tests for escalation notification: email rendering, call scripts, simulation mode, DB records, and webhook.
# ABOUTME: Covers send_email, generate_call_script, notify_engineer, and the /call-status endpoint.

from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.escalation import EscalationCallModel, EscalationGroupModel
from app.schemas import EscalationCallStatus, EscalationGroupStatus
from app.services.escalation_notifier import (
    generate_call_script,
    notify_engineer,
    send_email,
)


SAMPLE_GROUPS = [
    {
        "id": "grp-1",
        "severity": "critical",
        "category": "routing",
        "root_cause_id": "CR-01",
        "root_cause_confidence": 87,
        "device_count": 7,
        "incident_count": 2,
        "incidents": [
            {"id": "INC-001", "devices": ["CR-01", "AGG-01", "ACC-01"], "alarm_type": "link_down"},
            {"id": "INC-002", "devices": ["AGG-02", "SRV-02"], "alarm_type": "uplink_lost"},
        ],
        "recommended_actions": ["Check CR-01 physical connectivity", "Verify BGP/OSPF neighbor state"],
        "dashboard_url": "http://localhost:3000/incidents/INC-001",
    },
    {
        "id": "grp-2",
        "severity": "warning",
        "category": "switching",
        "root_cause_id": "AGG-03",
        "root_cause_confidence": 65,
        "device_count": 2,
        "incident_count": 1,
        "incidents": [
            {"id": "INC-003", "devices": ["AGG-03", "ACC-03"], "alarm_type": "flapping"},
        ],
        "recommended_actions": [],
        "dashboard_url": "http://localhost:3000/incidents/INC-003",
    },
]

SAMPLE_ENGINEER = {
    "id": "eng-ravi",
    "name": "Ravi Kumar",
    "phone": "+919876543210",
    "email": "ravi@example.com",
    "emergency_contact": "+919999999999",
    "is_active": True,
}

SIMULATION_CONFIG = SimpleNamespace(
    sendgrid_api_key="",
    sendgrid_from_email="",
    twilio_account_sid="",
    twilio_auth_token="",
    twilio_phone_number="",
    elevenlabs_api_key="",
    elevenlabs_voice_id="",
    escalation_base_url="",
)


# ===========================================================================
# Tests: email rendering
# ===========================================================================


class TestEmailRendering:
    @pytest.mark.asyncio
    async def test_email_renders_with_groups(self):
        """Rendered email contains severity badges, root cause info, and incident IDs."""
        from jinja2 import Environment, FileSystemLoader
        from pathlib import Path

        template_dir = Path(__file__).resolve().parent.parent / "app" / "templates"
        env = Environment(loader=FileSystemLoader(str(template_dir)), autoescape=True)
        template = env.get_template("escalation_email.html")

        html = template.render(
            engineer_name="Ravi Kumar",
            groups=SAMPLE_GROUPS,
            timestamp="2026-12-22T02:05:00Z",
        )

        assert "Ravi Kumar" in html
        assert "NOC Incident Commander" in html
        assert "critical" in html.lower()
        assert "warning" in html.lower()
        assert "CR-01" in html
        assert "87% confidence" in html
        assert "INC-001" in html
        assert "INC-002" in html
        assert "INC-003" in html
        assert "link_down" in html
        assert "Check CR-01 physical connectivity" in html
        assert "2</strong> incident groups" in html
        assert "2026-12-22T02:05:00Z" in html
        assert "automated notification" in html.lower()

    @pytest.mark.asyncio
    async def test_email_renders_single_group(self):
        """Single group renders '1 incident group' (no plural 's')."""
        from jinja2 import Environment, FileSystemLoader
        from pathlib import Path

        template_dir = Path(__file__).resolve().parent.parent / "app" / "templates"
        env = Environment(loader=FileSystemLoader(str(template_dir)), autoescape=True)
        template = env.get_template("escalation_email.html")

        html = template.render(
            engineer_name="Amit",
            groups=[SAMPLE_GROUPS[0]],
            timestamp="2026-12-22T02:05:00Z",
        )

        assert "1</strong> incident group " in html
        assert "1</strong> incident groups" not in html


# ===========================================================================
# Tests: call script generation
# ===========================================================================


class TestCallScript:
    def test_call_script_includes_all_groups(self):
        """Script with 3 groups mentions each group's severity, category, and device count."""
        groups = [
            {"severity": "critical", "category": "routing", "device_count": 7},
            {"severity": "warning", "category": "switching", "device_count": 2},
            {"severity": "minor", "category": "servers", "device_count": 1},
        ]
        script = generate_call_script("Ravi Kumar", groups)

        assert "NOC Incident Commander" in script
        assert "3 incident groups" in script
        assert "Group 1 is a critical routing issue affecting 7 devices" in script
        assert "Group 2 is a warning switching issue affecting 2 devices" in script
        assert "Group 3 is a minor servers issue affecting 1 device" in script
        assert "Details have been sent to your email" in script

    def test_call_script_single_group(self):
        """Single group uses '1 incident group' (no plural)."""
        groups = [{"severity": "major", "category": "firewall", "device_count": 3}]
        script = generate_call_script("Priya", groups)

        assert "1 incident group " in script
        assert "1 incident groups" not in script

    def test_call_script_device_plural(self):
        """1 device uses singular, 5 devices uses plural."""
        one = [{"severity": "critical", "category": "routing", "device_count": 1}]
        many = [{"severity": "critical", "category": "routing", "device_count": 5}]

        assert "1 device." in generate_call_script("A", one)
        assert "5 devices." in generate_call_script("A", many)


# ===========================================================================
# Tests: simulation mode
# ===========================================================================


class TestSimulationMode:
    @pytest.mark.asyncio
    async def test_simulation_mode_no_crash(self):
        """Empty API keys: send_email returns True, make_call returns a sim_ sid."""
        from app.services.escalation_notifier import make_call

        email_ok = await send_email(SAMPLE_ENGINEER, SAMPLE_GROUPS, SIMULATION_CONFIG)
        assert email_ok is True

        call_sid = await make_call("+919876543210", "test", SIMULATION_CONFIG, "")
        assert call_sid is not None
        assert call_sid.startswith("sim_")

    @pytest.mark.asyncio
    async def test_tts_simulation_returns_none(self):
        """Empty ElevenLabs key: generate_tts_audio returns None."""
        from app.services.escalation_notifier import generate_tts_audio

        result = await generate_tts_audio("test text", SIMULATION_CONFIG)
        assert result is None


# ===========================================================================
# Tests: notify_engineer creates call record
# ===========================================================================


class TestNotifyEngineer:
    @pytest.mark.asyncio
    async def test_notify_engineer_creates_call_record(self, db_session: AsyncSession):
        """After notify_engineer, an EscalationCallModel row exists in DB."""
        result = await notify_engineer(
            SAMPLE_ENGINEER,
            SAMPLE_GROUPS,
            SIMULATION_CONFIG,
            db_session,
        )

        assert result["email_sent"] is True
        assert result["call_sid"] is not None
        assert result["call_sid"].startswith("sim_")
        assert result["call_id"]

        rows = await db_session.execute(
            select(EscalationCallModel).where(EscalationCallModel.id == result["call_id"])
        )
        call = rows.scalar_one_or_none()
        assert call is not None
        assert call.engineer_id == "eng-ravi"
        assert call.call_type == "primary"
        assert call.attempt_number == 1
        assert call.status == EscalationCallStatus.INITIATED.value
        assert call.twilio_call_sid == result["call_sid"]


# ===========================================================================
# Tests: call-status webhook
# ===========================================================================


class TestCallStatusWebhook:
    @pytest.mark.asyncio
    async def test_webhook_updates_call_status(self, client: AsyncClient, db_session: AsyncSession):
        """POST /call-status with a known CallSid updates the call record."""
        group = EscalationGroupModel(
            id="grp-wh-1",
            window_id="win-1",
            incident_ids=["INC-001"],
            device_ids=["CR-01"],
            root_cause_id="CR-01",
            root_cause_type="router",
            category="routing",
            severity="critical",
            engineer_id="eng-ravi",
            status=EscalationGroupStatus.PENDING.value,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        db_session.add(group)

        call = EscalationCallModel(
            id="call-wh-1",
            group_id="grp-wh-1",
            engineer_id="eng-ravi",
            phone_number="+919876543210",
            call_type="primary",
            attempt_number=1,
            twilio_call_sid="CA_test_123",
            status=EscalationCallStatus.INITIATED.value,
            initiated_at=datetime.now(timezone.utc),
        )
        db_session.add(call)
        await db_session.commit()

        resp = await client.post(
            "/api/escalation/call-status",
            data={"CallSid": "CA_test_123", "CallStatus": "completed"},
        )
        assert resp.status_code == 200

        await db_session.refresh(call)
        assert call.status == EscalationCallStatus.COMPLETED.value
        assert call.completed_at is not None

        await db_session.refresh(group)
        assert group.status == EscalationGroupStatus.NOTIFIED.value

    @pytest.mark.asyncio
    async def test_webhook_no_answer_does_not_mark_notified(self, client: AsyncClient, db_session: AsyncSession):
        """POST /call-status with 'no-answer' updates call but group stays pending."""
        group = EscalationGroupModel(
            id="grp-wh-2",
            window_id="win-1",
            incident_ids=["INC-002"],
            device_ids=["FW-01"],
            root_cause_id="FW-01",
            root_cause_type="firewall",
            category="firewall",
            severity="major",
            engineer_id="eng-priya",
            status=EscalationGroupStatus.PENDING.value,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        db_session.add(group)

        call = EscalationCallModel(
            id="call-wh-2",
            group_id="grp-wh-2",
            engineer_id="eng-priya",
            phone_number="+912222222222",
            call_type="primary",
            attempt_number=1,
            twilio_call_sid="CA_test_456",
            status=EscalationCallStatus.INITIATED.value,
            initiated_at=datetime.now(timezone.utc),
        )
        db_session.add(call)
        await db_session.commit()

        resp = await client.post(
            "/api/escalation/call-status",
            data={"CallSid": "CA_test_456", "CallStatus": "no-answer"},
        )
        assert resp.status_code == 200

        await db_session.refresh(call)
        assert call.status == EscalationCallStatus.NO_ANSWER.value
        assert call.completed_at is not None

        await db_session.refresh(group)
        assert group.status == EscalationGroupStatus.PENDING.value

    @pytest.mark.asyncio
    async def test_webhook_unknown_sid_returns_200(self, client: AsyncClient):
        """POST /call-status with unknown CallSid still returns 200 (Twilio expects it)."""
        resp = await client.post(
            "/api/escalation/call-status",
            data={"CallSid": "CA_nonexistent", "CallStatus": "completed"},
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_webhook_empty_sid_returns_200(self, client: AsyncClient):
        """POST /call-status with no CallSid returns 200."""
        resp = await client.post(
            "/api/escalation/call-status",
            data={},
        )
        assert resp.status_code == 200
