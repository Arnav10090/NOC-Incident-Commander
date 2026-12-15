# ABOUTME: Tests for the 4 LLM response validators written BEFORE implementation.
# ABOUTME: Covers hallucination guard, format validator, confidence guard, and token budget.

from app.services.llm_validators import (
    confidence_guard,
    format_validator,
    hallucination_guard,
    token_budget,
)


class TestHallucinationGuard:
    def test_valid_explanation_passes(self):
        """Explanation mentioning only real devices passes."""
        text = "Device RTR-01 (Core-Router-1) experienced a link failure causing alarms on SW-02."
        valid_ids = {"RTR-01", "SW-02", "SW-03"}
        valid_names = {"Core-Router-1", "Access-Switch-2", "Access-Switch-3"}
        valid_alarm_types = {"link_down", "bgp_peer_loss"}

        passed, violations = hallucination_guard(text, valid_ids, valid_names, valid_alarm_types)
        assert passed is True
        assert violations == []

    def test_fabricated_device_id_fails(self):
        """Explanation referencing a device ID not in topology fails."""
        text = "The root cause is device RTR-99 which caused a cascade of alarms."
        valid_ids = {"RTR-01", "SW-02"}
        valid_names = {"Core-Router-1", "Access-Switch-2"}
        valid_alarm_types = {"link_down"}

        passed, violations = hallucination_guard(text, valid_ids, valid_names, valid_alarm_types)
        assert passed is False
        assert len(violations) > 0
        assert any("RTR-99" in v for v in violations)

    def test_fabricated_device_name_fails(self):
        """Explanation referencing a device name not in topology fails."""
        text = "The failure originated at Phantom-Router-X, disrupting downstream services."
        valid_ids = {"RTR-01"}
        valid_names = {"Core-Router-1"}
        valid_alarm_types = {"link_down"}

        passed, violations = hallucination_guard(text, valid_ids, valid_names, valid_alarm_types)
        assert passed is False
        assert len(violations) > 0

    def test_empty_explanation_passes(self):
        """Empty text has no hallucinations."""
        passed, violations = hallucination_guard("", {"RTR-01"}, {"Router-1"}, {"link_down"})
        assert passed is True
        assert violations == []

    def test_no_device_references_passes(self):
        """Text with no device-like references passes."""
        text = "The network experienced degraded performance during the incident window."
        passed, violations = hallucination_guard(
            text, {"RTR-01"}, {"Core-Router-1"}, {"link_down"}
        )
        assert passed is True
        assert violations == []

    def test_mixed_valid_and_invalid_references(self):
        """Text with both real and fabricated device references fails."""
        text = "RTR-01 and the fictitious RTR-77 both showed alarms."
        valid_ids = {"RTR-01", "SW-02"}
        valid_names = {"Core-Router-1"}
        valid_alarm_types = set()

        passed, violations = hallucination_guard(text, valid_ids, valid_names, valid_alarm_types)
        assert passed is False
        assert any("RTR-77" in v for v in violations)


class TestFormatValidator:
    def test_complete_ticket_passes(self):
        """Ticket with all required fields and valid values passes."""
        ticket = {
            "title": "Link failure on Core-Router-1",
            "description": "Root cause analysis identified RTR-01 as the failing device.",
            "impact": "1-High",
            "urgency": "2-Medium",
            "affected_cis": ["RTR-01", "SW-02"],
            "recommended_actions": ["Failover to backup path", "Replace faulty SFP module"],
        }
        passed, issues = format_validator(ticket)
        assert passed is True
        assert issues == []

    def test_missing_title_fails(self):
        """Ticket with empty title fails."""
        ticket = {
            "title": "",
            "description": "Some description",
            "impact": "1-High",
            "urgency": "1-High",
            "affected_cis": ["RTR-01"],
            "recommended_actions": ["Restart device"],
        }
        passed, issues = format_validator(ticket)
        assert passed is False
        assert "title" in issues

    def test_missing_field_fails(self):
        """Ticket missing a required field fails."""
        ticket = {
            "title": "Some title",
            "description": "Some description",
            "impact": "1-High",
            "urgency": "1-High",
            "affected_cis": ["RTR-01"],
        }
        passed, issues = format_validator(ticket)
        assert passed is False
        assert "recommended_actions" in issues

    def test_invalid_impact_fails(self):
        """Impact value not in allowed set fails."""
        ticket = {
            "title": "Some title",
            "description": "Some description",
            "impact": "Very High",
            "urgency": "1-High",
            "affected_cis": ["RTR-01"],
            "recommended_actions": ["Restart"],
        }
        passed, issues = format_validator(ticket)
        assert passed is False
        assert "impact" in issues

    def test_invalid_urgency_fails(self):
        """Urgency value not in allowed set fails."""
        ticket = {
            "title": "Some title",
            "description": "Some description",
            "impact": "1-High",
            "urgency": "Critical",
            "affected_cis": ["RTR-01"],
            "recommended_actions": ["Restart"],
        }
        passed, issues = format_validator(ticket)
        assert passed is False
        assert "urgency" in issues

    def test_empty_affected_cis_fails(self):
        """Empty affected_cis list fails."""
        ticket = {
            "title": "Some title",
            "description": "Some description",
            "impact": "1-High",
            "urgency": "1-High",
            "affected_cis": [],
            "recommended_actions": ["Restart"],
        }
        passed, issues = format_validator(ticket)
        assert passed is False
        assert "affected_cis" in issues

    def test_empty_recommended_actions_fails(self):
        """Empty recommended_actions list fails."""
        ticket = {
            "title": "Some title",
            "description": "Some description",
            "impact": "2-Medium",
            "urgency": "3-Low",
            "affected_cis": ["SW-01"],
            "recommended_actions": [],
        }
        passed, issues = format_validator(ticket)
        assert passed is False
        assert "recommended_actions" in issues

    def test_all_valid_impact_urgency_values(self):
        """All valid impact/urgency values are accepted."""
        for impact in ("1-High", "2-Medium", "3-Low"):
            for urgency in ("1-High", "2-Medium", "3-Low"):
                ticket = {
                    "title": "Title",
                    "description": "Desc",
                    "impact": impact,
                    "urgency": urgency,
                    "affected_cis": ["RTR-01"],
                    "recommended_actions": ["Fix it"],
                }
                passed, _ = format_validator(ticket)
                assert passed is True, f"Should accept impact={impact}, urgency={urgency}"


class TestConfidenceGuard:
    def test_confident_response_passes(self):
        """Clear, assertive text with high confidence passes."""
        text = "The root cause is RTR-01. The link failure caused a cascade of alarms."
        passed, reason = confidence_guard(text, model_confidence=0.85)
        assert passed is True

    def test_low_model_confidence_flags(self):
        """Model confidence below threshold flags the response."""
        text = "The root cause is RTR-01."
        passed, reason = confidence_guard(text, model_confidence=0.3, threshold=0.5)
        assert passed is False
        assert "confidence" in reason.lower()

    def test_hedging_response_flags(self):
        """Text with many hedging phrases flags the response."""
        text = (
            "It might be RTR-01, but I'm not sure. Possibly the issue is elsewhere. "
            "It could potentially be a different device. Perhaps we should investigate more. "
            "I'm not certain about this conclusion."
        )
        passed, reason = confidence_guard(text, model_confidence=None)
        assert passed is False
        assert "hedging" in reason.lower() or "uncertain" in reason.lower()

    def test_no_confidence_metadata_with_clear_text_passes(self):
        """No model confidence metadata but clear text passes."""
        text = "RTR-01 is the root cause. The evidence shows direct link failures."
        passed, reason = confidence_guard(text, model_confidence=None)
        assert passed is True

    def test_custom_threshold(self):
        """Custom threshold is respected."""
        passed, _ = confidence_guard("Clear text.", model_confidence=0.6, threshold=0.8)
        assert passed is False

        passed, _ = confidence_guard("Clear text.", model_confidence=0.6, threshold=0.4)
        assert passed is True


class TestTokenBudget:
    def test_short_response_passes(self):
        """Short response within budget passes."""
        text = "The root cause is RTR-01 due to a link failure."
        passed, estimated = token_budget(text, max_tokens=2000)
        assert passed is True
        assert estimated > 0

    def test_very_long_response_fails(self):
        """Response exceeding token budget fails."""
        text = "word " * 10000
        passed, estimated = token_budget(text, max_tokens=2000)
        assert passed is False
        assert estimated > 2000

    def test_exact_boundary(self):
        """Response at exactly the budget limit passes."""
        text = "x" * (2000 * 4)
        passed, estimated = token_budget(text, max_tokens=2000)
        assert passed is True

    def test_empty_response_passes(self):
        """Empty response passes."""
        passed, estimated = token_budget("", max_tokens=2000)
        assert passed is True
        assert estimated == 0

    def test_custom_max_tokens(self):
        """Custom max_tokens is respected."""
        text = "word " * 200
        passed, _ = token_budget(text, max_tokens=100)
        assert passed is False

        passed, _ = token_budget(text, max_tokens=5000)
        assert passed is True
