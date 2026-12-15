# ABOUTME: Main root-cause analysis engine — the full pipeline.
# ABOUTME: Orchestrates signals, scoring, set cover, confidence, and maintenance filtering.

import networkx as nx

from app.schemas import DeviceType
from app.schemas.alarm import Alarm
from app.schemas.incident import Candidate, SignalScores
from app.services.confidence import calibrate, raw_confidence
from app.services.rca_signals import (
    blast_radius,
    change_correlation,
    coverage,
    direct_evidence,
    precision,
    silence,
    time_first,
)

SIGNAL_WEIGHTS = {
    "coverage": 0.30,
    "precision": 0.15,
    "time_first": 0.15,
    "silence": 0.10,
    "direct_evidence": 0.20,
    "change_correlation": 0.10,
}


def generate_candidates(
    graph: nx.Graph,
    alarming_device_ids: set[str],
) -> list[str]:
    """Generate candidate root causes.

    1. All alarming devices
    2. All neighbors of alarming devices (1 hop)
    Returns deduplicated list of candidate device IDs.
    """
    candidates: set[str] = set()
    for device_id in alarming_device_ids:
        if device_id in graph:
            candidates.add(device_id)
            candidates.update(graph.neighbors(device_id))
    return list(candidates)


def score_candidate(
    candidate_id: str,
    graph: nx.Graph,
    alarms: list[Alarm],
    alarming_device_ids: set[str],
    maintenance_devices: list[str],
    recent_changes: list[dict],
) -> Candidate:
    """Compute all 6 signals and weighted composite score for one candidate."""
    storm_time = min(a.timestamp for a in alarms)

    signals = SignalScores(
        coverage=coverage(candidate_id, alarming_device_ids, graph),
        precision=precision(candidate_id, alarming_device_ids, graph),
        time_first=time_first(candidate_id, alarms),
        silence=silence(candidate_id, alarming_device_ids, graph),
        direct_evidence=direct_evidence(candidate_id, alarms),
        change_correlation=change_correlation(candidate_id, recent_changes, storm_time),
    )

    composite = (
        SIGNAL_WEIGHTS["coverage"] * signals.coverage
        + SIGNAL_WEIGHTS["precision"] * signals.precision
        + SIGNAL_WEIGHTS["time_first"] * signals.time_first
        + SIGNAL_WEIGHTS["silence"] * signals.silence
        + SIGNAL_WEIGHTS["direct_evidence"] * signals.direct_evidence
        + SIGNAL_WEIGHTS["change_correlation"] * signals.change_correlation
    )

    node_data = graph.nodes[candidate_id]
    return Candidate(
        device_id=candidate_id,
        device_name=node_data.get("name", candidate_id),
        device_type=node_data.get("type", DeviceType.SWITCH),
        rank=0,
        score=round(composite, 4),
        confidence=0.0,
        signals=signals,
    )


def filter_maintenance_decoys(
    candidates: list[Candidate],
    graph: nx.Graph,
    alarming_device_ids: set[str],
    maintenance_devices: list[str],
) -> list[Candidate]:
    """Remove candidates in maintenance that have no dependency path to any alarm."""
    if not maintenance_devices:
        return candidates

    maint_set = set(maintenance_devices)
    result = []
    for c in candidates:
        if c.device_id not in maint_set:
            result.append(c)
            continue
        blast = blast_radius(c.device_id, graph)
        if c.device_id in alarming_device_ids:
            blast = blast | {c.device_id}
        if blast & alarming_device_ids:
            result.append(c)
    return result


def analyze_storm(
    topology: nx.Graph,
    alarms: list[Alarm],
    maintenance_devices: list[str] | None = None,
    recent_changes: list[dict] | None = None,
) -> list[Candidate]:
    """Full root-cause analysis pipeline.

    1. Identify alarming device IDs from alarms
    2. Generate candidates
    3. Score each candidate
    4. Filter maintenance decoys
    5. Sort by score descending
    6. Assign ranks (1, 2, 3, ...)
    7. Set confidence on top candidate

    Returns candidates sorted by score (highest first).
    """
    if not alarms:
        return []

    if maintenance_devices is None:
        maintenance_devices = []
    if recent_changes is None:
        recent_changes = []

    alarming_device_ids = {a.device_id for a in alarms}
    candidate_ids = generate_candidates(topology, alarming_device_ids)

    candidates = [
        score_candidate(
            cid, topology, alarms, alarming_device_ids,
            maintenance_devices, recent_changes,
        )
        for cid in candidate_ids
    ]

    candidates = filter_maintenance_decoys(
        candidates, topology, alarming_device_ids, maintenance_devices,
    )

    candidates.sort(key=lambda c: c.score, reverse=True)

    for i, c in enumerate(candidates):
        c.rank = i + 1

    if len(candidates) >= 2:
        conf = raw_confidence(candidates[0].score, candidates[1].score)
        candidates[0].confidence = calibrate(conf)
    elif len(candidates) == 1:
        conf = raw_confidence(candidates[0].score, 0.0)
        candidates[0].confidence = calibrate(conf)

    return candidates
