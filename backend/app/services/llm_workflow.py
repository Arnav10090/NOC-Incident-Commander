# ABOUTME: LangGraph multi-step copilot workflow with explanation, severity, ticket, and runbook nodes.
# ABOUTME: Uses mock responses when no API key is configured; calls Portkey/Claude otherwise.

import os
import time
from typing import Any, TypedDict

from langgraph.graph import END, StateGraph

from app.config import settings
from app.services.llm_validators import (
    confidence_guard,
    format_validator,
    hallucination_guard,
    token_budget,
)
from app.services.runbook_retriever import RunbookRetriever

_retriever = RunbookRetriever()
_RUNBOOKS_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "runbooks")
if os.path.isdir(_RUNBOOKS_DIR):
    _retriever.load_runbooks(_RUNBOOKS_DIR)


class CopilotState(TypedDict):
    incident_id: str
    incident: dict[str, Any]
    candidates: list[dict[str, Any]]
    topology_subgraph: dict[str, Any]
    alarms: list[dict[str, Any]]
    explanation: str | None
    explanation_model: str | None
    severity: dict[str, Any] | None
    ticket: dict[str, Any] | None
    runbooks: list[dict[str, Any]]
    errors: list[str]


def make_initial_state(
    incident_id: str,
    incident: dict[str, Any],
    alarms: list[dict[str, Any]],
    topology_subgraph: dict[str, Any],
) -> CopilotState:
    """Build the initial workflow state from loaded context."""
    candidates = incident.get("candidates", [])
    return CopilotState(
        incident_id=incident_id,
        incident=incident,
        candidates=candidates,
        topology_subgraph=topology_subgraph,
        alarms=alarms,
        explanation=None,
        explanation_model=None,
        severity=None,
        ticket=None,
        runbooks=[],
        errors=[],
    )


def _is_mock_mode() -> bool:
    return not settings.portkey_api_key


def _get_top_candidate(state: CopilotState) -> dict[str, Any] | None:
    inc = state["incident"]
    if inc.get("top_candidate"):
        return inc["top_candidate"]
    candidates = state["candidates"]
    if candidates:
        return candidates[0]
    return None


def _call_llm(system_prompt: str, user_prompt: str) -> tuple[str, str]:
    """Call the LLM through Portkey gateway, or return a mock response."""
    if _is_mock_mode():
        return "", "mock"

    from portkey_ai import Portkey

    client = Portkey(
        base_url=settings.portkey_base_url,
        api_key=settings.portkey_api_key,
    )
    response = client.chat.completions.create(
        model=settings.portkey_model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        max_tokens=512,
    )
    text = response.choices[0].message.content or ""
    model = response.model or settings.portkey_model
    return text, model


async def generate_explanation(state: CopilotState) -> CopilotState:
    """Generate a natural language explanation of the root-cause analysis."""
    top = _get_top_candidate(state)
    if not top:
        state["errors"].append("No candidates available for explanation")
        state["explanation"] = "No root-cause candidates were identified."
        state["explanation_model"] = "none"
        return state

    start = time.monotonic()

    if _is_mock_mode():
        device_id = top["device_id"]
        device_name = top["device_name"]
        device_type = top["device_type"]
        score = top["score"]
        confidence = top["confidence"]
        alarm_count = state["incident"].get("alarm_count", len(state["alarms"]))
        affected = state["incident"].get("affected_device_count", 0)

        explanation = (
            f"## Root Cause Analysis\n\n"
            f"The analysis identified **{device_name}** ({device_id}) as the most likely "
            f"root cause with a confidence of {confidence:.0%}.\n\n"
            f"### Evidence\n\n"
            f"- **Device:** {device_name} ({device_type})\n"
            f"- **Score:** {score:.2f}\n"
            f"- **Alarm storm:** {alarm_count} alarms across {affected} devices\n"
            f"- **Signal breakdown:** coverage={top['signals']['coverage']:.2f}, "
            f"direct_evidence={top['signals']['direct_evidence']:.2f}, "
            f"time_first={top['signals']['time_first']:.2f}\n\n"
            f"The device showed direct alarm evidence and was the earliest to alarm, "
            f"with high topology coverage of the affected area."
        )
        model = "mock"
    else:
        system_prompt = (
            "You are explaining root-cause analysis results for a network incident. "
            "Only reference devices and alarms that exist in the provided data. "
            "Do not fabricate information. Output markdown."
        )
        user_prompt = (
            f"Top candidate: {top}\n"
            f"All candidates: {state['candidates']}\n"
            f"Alarms: {state['alarms']}\n"
            f"Topology: {state['topology_subgraph']}\n\n"
            f"Explain why {top['device_name']} ({top['device_id']}) is the most likely root cause."
        )
        explanation, model = _call_llm(system_prompt, user_prompt)

    valid_ids = {d["id"] for d in state["topology_subgraph"].get("devices", [])}
    valid_names = {d["name"] for d in state["topology_subgraph"].get("devices", [])}
    valid_alarms = {a["alarm_type"] for a in state["alarms"]}

    passed, violations = hallucination_guard(explanation, valid_ids, valid_names, valid_alarms)
    if not passed:
        state["errors"].append(f"Hallucination guard: {violations}")

    passed_budget, tokens = token_budget(explanation)
    if not passed_budget:
        state["errors"].append(f"Token budget exceeded: {tokens} estimated tokens")

    state["explanation"] = explanation
    state["explanation_model"] = model
    state["explanation_latency_ms"] = int((time.monotonic() - start) * 1000)
    return state


async def assess_severity(state: CopilotState) -> CopilotState:
    """Assess incident severity as P1-P4."""
    top = _get_top_candidate(state)
    alarms = state["alarms"]
    incident = state["incident"]

    critical_count = sum(1 for a in alarms if a.get("severity") == "critical")
    total = len(alarms)
    affected_count = incident.get("affected_device_count", 0)

    is_core_device = top and top.get("device_type") in ("router", "server") if top else False
    critical_ratio = critical_count / total if total > 0 else 0

    if _is_mock_mode():
        if critical_ratio > 0.5 and is_core_device:
            severity = "P1"
            reasoning = (
                f"P1: {critical_count}/{total} alarms are critical and the root cause "
                f"is a core {top['device_type']} ({top['device_name']}), "
                f"affecting {affected_count} devices."
            )
        elif critical_ratio > 0.3 or is_core_device:
            severity = "P2"
            reasoning = (
                f"P2: Significant impact with {critical_count} critical alarms "
                f"across {affected_count} affected devices."
            )
        elif total > 3:
            severity = "P3"
            reasoning = f"P3: Moderate alarm storm with {total} alarms but limited critical impact."
        else:
            severity = "P4"
            reasoning = f"P4: Minor incident with {total} alarms and low severity distribution."
        model = "mock"
    else:
        system_prompt = (
            "You are assessing the severity of a network incident. "
            "Return exactly one of: P1, P2, P3, P4. "
            "P1 = critical/widespread, P2 = major, P3 = moderate, P4 = minor. "
            "If >50% alarms are critical AND a core device (router/server) is affected, "
            "severity must be P1."
        )
        user_prompt = (
            f"Incident: {incident}\n"
            f"Alarms: {alarms}\n"
            f"Top candidate: {top}\n"
            f"Critical alarms: {critical_count}/{total}\n"
            f"Affected devices: {affected_count}\n\n"
            f"Assess severity and provide reasoning."
        )
        response_text, model = _call_llm(system_prompt, user_prompt)
        severity = "P2"
        for p in ("P1", "P2", "P3", "P4"):
            if p in response_text:
                severity = p
                break
        reasoning = response_text

        if critical_ratio > 0.5 and is_core_device and severity != "P1":
            severity = "P1"
            reasoning += " [Overridden to P1: >50% critical alarms on core device]"

    state["severity"] = {
        "incident_id": state["incident_id"],
        "severity": severity,
        "reasoning": reasoning,
        "model": model,
    }
    return state


async def draft_ticket(state: CopilotState) -> CopilotState:
    """Generate a ServiceNow-format ticket draft."""
    top = _get_top_candidate(state)
    severity = state.get("severity", {})
    incident = state["incident"]
    alarms = state["alarms"]

    if _is_mock_mode():
        device_name = top["device_name"] if top else "Unknown"
        device_id = top["device_id"] if top else "N/A"
        device_type = top["device_type"] if top else "unknown"
        sev = severity.get("severity", "P3") if severity else "P3"

        impact_map = {"P1": "1-High", "P2": "1-High", "P3": "2-Medium", "P4": "3-Low"}
        urgency_map = {"P1": "1-High", "P2": "2-Medium", "P3": "2-Medium", "P4": "3-Low"}

        affected_devices = list({a["device_id"] for a in alarms})

        ticket = {
            "title": f"{device_type.title()} failure on {device_name} ({device_id})",
            "description": (
                f"Root cause analysis identified {device_name} ({device_id}) as the "
                f"primary failure point. {len(alarms)} alarms were generated across "
                f"{incident.get('affected_device_count', len(affected_devices))} devices. "
                f"Severity assessed as {sev}."
            ),
            "impact": impact_map.get(sev, "2-Medium"),
            "urgency": urgency_map.get(sev, "2-Medium"),
            "affected_cis": affected_devices if affected_devices else [device_id],
            "recommended_actions": [
                f"Investigate {device_name} ({device_id}) for hardware/software failure",
                "Check redundancy and failover status",
                "Review recent configuration changes",
                "Monitor for alarm recurrence after resolution",
            ],
        }
        model = "mock"
    else:
        system_prompt = (
            "Generate a ServiceNow incident ticket. Return valid JSON with fields: "
            "title, description, impact (1-High|2-Medium|3-Low), urgency (same), "
            "affected_cis (list of device IDs), recommended_actions (list of strings). "
            "Only reference real devices from the provided data."
        )
        user_prompt = (
            f"Incident: {incident}\n"
            f"Top candidate: {top}\n"
            f"Severity: {severity}\n"
            f"Alarms: {alarms}\n"
        )
        response_text, model = _call_llm(system_prompt, user_prompt)
        import json
        try:
            ticket = json.loads(response_text)
        except json.JSONDecodeError:
            ticket = {
                "title": f"Incident {state['incident_id']}",
                "description": response_text,
                "impact": "2-Medium",
                "urgency": "2-Medium",
                "affected_cis": [top["device_id"]] if top else [],
                "recommended_actions": ["Review incident details"],
            }

    passed, issues = format_validator(ticket)
    if not passed:
        state["errors"].append(f"Ticket format issues: {issues}")

    state["ticket"] = ticket
    state["ticket_model"] = model
    return state


async def retrieve_runbooks_step(state: CopilotState) -> CopilotState:
    """Retrieve relevant runbooks based on the root cause device type and fault."""
    top = _get_top_candidate(state)
    if not top:
        state["runbooks"] = []
        return state

    device_type = top.get("device_type", "router")
    alarms = state["alarms"]
    fault_types = list({a["alarm_type"] for a in alarms if a["device_id"] == top["device_id"]})
    fault_type = fault_types[0] if fault_types else "down"

    matches = _retriever.search(device_type=device_type, fault_type=fault_type)
    state["runbooks"] = [m.model_dump() for m in matches]
    return state


def _build_copilot_graph() -> StateGraph:
    """Build the LangGraph workflow: explain → severity → ticket → runbooks."""
    graph = StateGraph(CopilotState)
    graph.add_node("explain", generate_explanation)
    graph.add_node("severity", assess_severity)
    graph.add_node("ticket", draft_ticket)
    graph.add_node("runbooks", retrieve_runbooks_step)
    graph.set_entry_point("explain")
    graph.add_edge("explain", "severity")
    graph.add_edge("severity", "ticket")
    graph.add_edge("ticket", "runbooks")
    graph.add_edge("runbooks", END)
    return graph.compile()


copilot_graph = _build_copilot_graph()


async def run_copilot_graph(state: CopilotState) -> CopilotState:
    """Run the full copilot workflow through the LangGraph StateGraph."""
    result = await copilot_graph.ainvoke(state)
    return result


async def chat_followup(
    incident_id: str,
    incident: dict[str, Any],
    alarms: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
    message: str,
) -> tuple[str, str, int]:
    """Handle a follow-up chat question about an incident."""
    start = time.monotonic()

    if _is_mock_mode():
        top_name = "unknown device"
        if candidates:
            top = candidates[0]
            top_name = f"{top.get('device_name', top.get('device_id', 'unknown'))}"
        response = (
            f"Regarding your question about incident {incident_id}: "
            f"Based on the analysis, {top_name} was identified as the most likely "
            f"root cause due to its position in the network topology and the alarm "
            f"correlation patterns observed during the storm. The scoring signals "
            f"(coverage, direct evidence, time-first) all pointed to this device "
            f"as the origin of the cascading failures."
        )
        latency_ms = int((time.monotonic() - start) * 1000)
        return response, "mock", latency_ms

    system_prompt = (
        "You are a network operations AI assistant answering follow-up questions "
        "about a specific incident. Only reference data that was provided. "
        "Do not fabricate information."
    )
    user_prompt = (
        f"Incident ID: {incident_id}\n"
        f"Incident: {incident}\n"
        f"Candidates: {candidates}\n"
        f"Alarms: {alarms}\n\n"
        f"User question: {message}"
    )
    response, model = _call_llm(system_prompt, user_prompt)

    latency_ms = int((time.monotonic() - start) * 1000)
    return response, model, latency_ms
