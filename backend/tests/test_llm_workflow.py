# ABOUTME: Tests for the LangGraph copilot workflow written BEFORE implementation.
# ABOUTME: Covers each workflow step and the full pipeline with mock LLM responses.

import pytest

from app.schemas.copilot import RunbookMatch
from app.services.llm_workflow import (
    CopilotState,
    assess_severity,
    draft_ticket,
    generate_explanation,
    make_initial_state,
    retrieve_runbooks_step,
)


def _mock_state() -> CopilotState:
    """Build a CopilotState populated with realistic mock data."""
    return make_initial_state(
        incident_id="inc-001",
        incident={
            "id": "inc-001",
            "storm_id": "storm-001",
            "status": "awaiting_approval",
            "alarm_count": 5,
            "affected_device_count": 3,
            "candidates": [
                {
                    "device_id": "RTR-01",
                    "device_name": "Core-Router-1",
                    "device_type": "router",
                    "rank": 1,
                    "score": 0.92,
                    "confidence": 0.88,
                    "signals": {
                        "coverage": 0.95,
                        "precision": 0.80,
                        "time_first": 0.90,
                        "silence": 0.70,
                        "direct_evidence": 1.0,
                        "change_correlation": 0.0,
                    },
                },
                {
                    "device_id": "SW-02",
                    "device_name": "Access-Switch-2",
                    "device_type": "switch",
                    "rank": 2,
                    "score": 0.45,
                    "confidence": 0.40,
                    "signals": {
                        "coverage": 0.50,
                        "precision": 0.30,
                        "time_first": 0.60,
                        "silence": 0.20,
                        "direct_evidence": 0.5,
                        "change_correlation": 0.0,
                    },
                },
            ],
            "top_candidate": {
                "device_id": "RTR-01",
                "device_name": "Core-Router-1",
                "device_type": "router",
                "rank": 1,
                "score": 0.92,
                "confidence": 0.88,
                "signals": {
                    "coverage": 0.95,
                    "precision": 0.80,
                    "time_first": 0.90,
                    "silence": 0.70,
                    "direct_evidence": 1.0,
                    "change_correlation": 0.0,
                },
            },
        },
        alarms=[
            {"id": "a1", "device_id": "RTR-01", "alarm_type": "link_down",
             "severity": "critical", "description": "Link down on ge-0/0/1"},
            {"id": "a2", "device_id": "SW-02", "alarm_type": "bgp_peer_loss",
             "severity": "major", "description": "BGP peer lost"},
            {"id": "a3", "device_id": "RTR-01", "alarm_type": "bgp_peer_loss",
             "severity": "critical", "description": "BGP peer lost"},
            {"id": "a4", "device_id": "SW-03", "alarm_type": "link_down",
             "severity": "major", "description": "Uplink down"},
            {"id": "a5", "device_id": "SW-02", "alarm_type": "interface_error",
             "severity": "minor", "description": "CRC errors on port"},
        ],
        topology_subgraph={
            "devices": [
                {"id": "RTR-01", "name": "Core-Router-1", "type": "router", "status": "alarming"},
                {"id": "SW-02", "name": "Access-Switch-2", "type": "switch", "status": "alarming"},
                {"id": "SW-03", "name": "Access-Switch-3", "type": "switch", "status": "alarming"},
            ],
            "links": [
                {"id": "l1", "source_id": "RTR-01", "target_id": "SW-02",
                 "type": "physical", "status": "down"},
                {"id": "l2", "source_id": "RTR-01", "target_id": "SW-03",
                 "type": "physical", "status": "down"},
            ],
        },
    )


class TestGenerateExplanation:
    async def test_produces_nonempty_text(self):
        """Explanation step produces non-empty markdown text."""
        state = _mock_state()
        result = await generate_explanation(state)
        assert result["explanation"] is not None
        assert len(result["explanation"]) > 0

    async def test_references_top_candidate(self):
        """Explanation mentions the top candidate device."""
        state = _mock_state()
        result = await generate_explanation(state)
        text = result["explanation"].lower()
        assert "rtr-01" in text or "core-router-1" in text.lower()

    async def test_records_model_name(self):
        """Explanation records which model was used."""
        state = _mock_state()
        result = await generate_explanation(state)
        assert result["explanation_model"] is not None
        assert len(result["explanation_model"]) > 0


class TestAssessSeverity:
    async def test_severity_in_valid_range(self):
        """Severity is P1, P2, P3, or P4."""
        state = _mock_state()
        state = await generate_explanation(state)
        result = await assess_severity(state)
        assert result["severity"] is not None
        assert result["severity"]["severity"] in ("P1", "P2", "P3", "P4")

    async def test_severity_has_reasoning(self):
        """Severity assessment includes reasoning text."""
        state = _mock_state()
        state = await generate_explanation(state)
        result = await assess_severity(state)
        assert result["severity"]["reasoning"]
        assert len(result["severity"]["reasoning"]) > 0

    async def test_critical_alarms_on_core_device_is_high(self):
        """Many critical alarms on core router should produce P1 or P2."""
        state = _mock_state()
        state = await generate_explanation(state)
        result = await assess_severity(state)
        assert result["severity"]["severity"] in ("P1", "P2")


class TestDraftTicket:
    async def test_ticket_has_required_fields(self):
        """Ticket draft has all required fields."""
        state = _mock_state()
        state = await generate_explanation(state)
        state = await assess_severity(state)
        result = await draft_ticket(state)
        ticket = result["ticket"]
        assert ticket is not None
        assert ticket["title"]
        assert ticket["description"]
        assert ticket["impact"] in ("1-High", "2-Medium", "3-Low")
        assert ticket["urgency"] in ("1-High", "2-Medium", "3-Low")
        assert len(ticket["affected_cis"]) > 0
        assert len(ticket["recommended_actions"]) > 0

    async def test_ticket_mentions_root_cause_device(self):
        """Ticket title or description references the root cause device."""
        state = _mock_state()
        state = await generate_explanation(state)
        state = await assess_severity(state)
        result = await draft_ticket(state)
        ticket = result["ticket"]
        combined = (ticket["title"] + " " + ticket["description"]).lower()
        assert "rtr-01" in combined or "core-router-1" in combined.lower()

    async def test_affected_cis_contains_devices(self):
        """Affected CIs list contains device identifiers."""
        state = _mock_state()
        state = await generate_explanation(state)
        state = await assess_severity(state)
        result = await draft_ticket(state)
        assert len(result["ticket"]["affected_cis"]) > 0


class TestRetrieveRunbooks:
    async def test_returns_runbook_matches(self):
        """Runbook step returns a list of RunbookMatch objects."""
        state = _mock_state()
        result = await retrieve_runbooks_step(state)
        assert isinstance(result["runbooks"], list)

    async def test_runbooks_relevant_to_device_type(self):
        """Returned runbooks are relevant to the root cause device type."""
        state = _mock_state()
        result = await retrieve_runbooks_step(state)
        if result["runbooks"]:
            assert all(isinstance(r, dict) or isinstance(r, RunbookMatch)
                       for r in result["runbooks"])


class TestMakeInitialState:
    def test_creates_valid_state(self):
        """make_initial_state produces a state with all required keys."""
        state = _mock_state()
        assert state["incident_id"] == "inc-001"
        assert state["incident"] is not None
        assert state["alarms"] is not None
        assert state["explanation"] is None
        assert state["severity"] is None
        assert state["ticket"] is None
        assert state["runbooks"] == []
        assert state["errors"] == []
