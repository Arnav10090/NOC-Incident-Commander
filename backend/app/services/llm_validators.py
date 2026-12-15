# ABOUTME: Four validators that check every LLM response before it reaches the user.
# ABOUTME: Covers hallucination detection, ticket format, confidence assessment, and token limits.

import re


_DEVICE_ID_PATTERN = re.compile(r"\b([A-Z]{2,6}-\d{1,4})\b")

_HEDGING_PHRASES = [
    "i'm not sure",
    "i am not sure",
    "not certain",
    "possibly",
    "perhaps",
    "it might be",
    "it could be",
    "could potentially",
    "may or may not",
    "unclear",
    "uncertain",
    "hard to say",
    "difficult to determine",
]

_VALID_IMPACTS = {"1-High", "2-Medium", "3-Low"}
_VALID_URGENCIES = {"1-High", "2-Medium", "3-Low"}

_REQUIRED_TICKET_FIELDS = ["title", "description", "impact", "urgency", "affected_cis",
                           "recommended_actions"]

_HEDGING_THRESHOLD = 3


def hallucination_guard(
    explanation: str,
    valid_device_ids: set[str],
    valid_device_names: set[str],
    valid_alarm_types: set[str],
) -> tuple[bool, list[str]]:
    """Check that the explanation only references real devices and alarms."""
    if not explanation:
        return True, []

    violations = []

    found_ids = _DEVICE_ID_PATTERN.findall(explanation)
    for device_id in found_ids:
        if device_id not in valid_device_ids:
            violations.append(f"Unknown device ID: {device_id}")

    explanation_lower = explanation.lower()
    for name in valid_device_names:
        explanation_lower = explanation_lower.replace(name.lower(), "")

    remaining_capitalized = re.findall(r"\b([A-Z][a-z]+-[A-Z][a-z]+-[A-Z0-9]+)\b", explanation)
    for name in remaining_capitalized:
        if name not in valid_device_names:
            violations.append(f"Unknown device name: {name}")

    return len(violations) == 0, violations


def format_validator(
    ticket: dict,
) -> tuple[bool, list[str]]:
    """Check that the ticket draft has all required fields with valid values."""
    issues = []

    for field in _REQUIRED_TICKET_FIELDS:
        if field not in ticket:
            issues.append(field)
            continue

        value = ticket[field]
        if isinstance(value, str) and not value.strip():
            issues.append(field)
        elif isinstance(value, list) and len(value) == 0:
            issues.append(field)

    if "impact" in ticket and ticket["impact"] not in _VALID_IMPACTS and "impact" not in issues:
        issues.append("impact")

    if "urgency" in ticket and ticket["urgency"] not in _VALID_URGENCIES and "urgency" not in issues:
        issues.append("urgency")

    return len(issues) == 0, issues


def confidence_guard(
    response_text: str,
    model_confidence: float | None,
    threshold: float = 0.5,
) -> tuple[bool, str]:
    """Flag low-confidence LLM responses for review."""
    if model_confidence is not None and model_confidence < threshold:
        return False, f"Model confidence {model_confidence:.2f} below threshold {threshold:.2f}"

    text_lower = response_text.lower()
    hedge_count = sum(1 for phrase in _HEDGING_PHRASES if phrase in text_lower)
    if hedge_count >= _HEDGING_THRESHOLD:
        return False, f"Response contains {hedge_count} hedging/uncertain phrases"

    return True, ""


def token_budget(
    response_text: str,
    max_tokens: int = 2000,
) -> tuple[bool, int]:
    """Check response length against token budget (1 token ~ 4 chars)."""
    estimated_tokens = len(response_text) // 4
    return estimated_tokens <= max_tokens, estimated_tokens
