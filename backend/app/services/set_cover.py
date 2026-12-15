# ABOUTME: Greedy set cover for multi-fault root-cause selection.
# ABOUTME: Iteratively picks candidates that explain the most unexplained alarms.

import networkx as nx

from app.schemas.incident import Candidate
from app.services.rca_signals import blast_radius


def greedy_set_cover(
    candidates: list[Candidate],
    alarming_device_ids: set[str],
    graph: nx.Graph,
    coverage_threshold: float = 0.95,
    min_coverage_gain: float = 0.05,
) -> list[Candidate]:
    """For multi-fault scenarios: pick the smallest set of candidates
    that collectively explain ≥ coverage_threshold of alarms.

    1. Start with the top candidate (highest score)
    2. Mark its covered alarms as explained
    3. Pick the next candidate that explains the most remaining alarms
    4. Stop when coverage >= threshold or no candidate adds >= min_gain
    5. Return the selected set
    """
    if not candidates or not alarming_device_ids:
        return []

    total = len(alarming_device_ids)
    explained: set[str] = set()
    selected: list[Candidate] = []
    remaining = sorted(candidates, key=lambda c: c.score, reverse=True)

    while remaining:
        best_candidate = None
        best_new_covered: set[str] = set()

        for c in remaining:
            blast = blast_radius(c.device_id, graph)
            if c.device_id in alarming_device_ids:
                blast = blast | {c.device_id}
            new_covered = (blast & alarming_device_ids) - explained
            if len(new_covered) > len(best_new_covered):
                best_candidate = c
                best_new_covered = new_covered

        if best_candidate is None or not best_new_covered:
            break

        gain = len(best_new_covered) / total
        if gain < min_coverage_gain:
            break

        selected.append(best_candidate)
        explained.update(best_new_covered)
        remaining.remove(best_candidate)

        if len(explained) / total >= coverage_threshold:
            break

    return selected
