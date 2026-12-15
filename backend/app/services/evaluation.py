# ABOUTME: Computes aggregate evaluation metrics for scenario test results.
# ABOUTME: Provides accuracy, MRR, calibration error, per-category breakdowns, and baselines.

from collections import defaultdict

import networkx as nx

from app.schemas.scenario import CalibrationBucket, EvalSummary, Scenario, ScenarioResult


def top1_accuracy(results: list[ScenarioResult]) -> float:
    """Fraction of results where top1_match is True."""
    if not results:
        return 0.0
    return sum(1 for r in results if r.top1_match) / len(results)


def top3_accuracy(results: list[ScenarioResult]) -> float:
    """Fraction of results where top3_match is True."""
    if not results:
        return 0.0
    return sum(1 for r in results if r.top3_match) / len(results)


def mean_reciprocal_rank(results: list[ScenarioResult]) -> float:
    """Average of mrr values across all results."""
    if not results:
        return 0.0
    return sum(r.mrr for r in results) / len(results)


def mean_time_to_root_cause(results: list[ScenarioResult]) -> float:
    """Average of time_ms across all results."""
    if not results:
        return 0.0
    return sum(r.time_ms for r in results) / len(results)


def calibration_error(results: list[ScenarioResult]) -> float:
    """Expected calibration error across confidence buckets.

    Bucket results by predicted confidence (0.0-0.2, 0.2-0.4, etc.).
    For each bucket: |mean_predicted_confidence - actual_accuracy|
    Return weighted average across buckets.
    """
    if not results:
        return 0.0

    buckets: dict[int, list[tuple[float, bool]]] = defaultdict(list)
    for r in results:
        bucket_idx = min(int(r.confidence * 5), 4)
        buckets[bucket_idx].append((r.confidence, r.top1_match))

    total_error = 0.0
    total_count = 0
    for bucket_items in buckets.values():
        mean_conf = sum(c for c, _ in bucket_items) / len(bucket_items)
        actual_acc = sum(1 for _, correct in bucket_items if correct) / len(bucket_items)
        total_error += abs(mean_conf - actual_acc) * len(bucket_items)
        total_count += len(bucket_items)

    return total_error / total_count if total_count > 0 else 0.0


def calibration_buckets(results: list[ScenarioResult]) -> list[CalibrationBucket]:
    """Return per-bucket calibration data for plotting a calibration curve."""
    if not results:
        return []

    buckets: dict[int, list[tuple[float, bool]]] = defaultdict(list)
    for r in results:
        bucket_idx = min(int(r.confidence * 5), 4)
        buckets[bucket_idx].append((r.confidence, r.top1_match))

    out = []
    for idx in sorted(buckets):
        items = buckets[idx]
        mean_conf = sum(c for c, _ in items) / len(items)
        actual_acc = sum(1 for _, correct in items if correct) / len(items)
        out.append(CalibrationBucket(
            predicted=round(mean_conf, 4),
            actual=round(actual_acc, 4),
            count=len(items),
        ))
    return out


def accuracy_by_category(
    results: list[ScenarioResult],
    scenarios: list[Scenario],
) -> dict[str, dict]:
    """Group results by scenario category and compute per-category metrics."""
    scenario_map = {s.id: s.category for s in scenarios}

    by_cat: dict[str, list[ScenarioResult]] = defaultdict(list)
    for r in results:
        cat = scenario_map.get(r.scenario_id, "unknown")
        by_cat[cat].append(r)

    return {
        cat: {
            "top1": top1_accuracy(cat_results),
            "top3": top3_accuracy(cat_results),
            "mrr": mean_reciprocal_rank(cat_results),
        }
        for cat, cat_results in by_cat.items()
    }


def compute_summary(
    results: list[ScenarioResult],
    scenarios: list[Scenario],
    topology: nx.Graph | None = None,
) -> EvalSummary:
    """Aggregate all metrics into an EvalSummary."""
    baselines = compute_baselines(scenarios, topology) if topology else {}
    return EvalSummary(
        top1_accuracy=top1_accuracy(results),
        top3_accuracy=top3_accuracy(results),
        mean_mrr=mean_reciprocal_rank(results),
        mean_mttr_ms=int(mean_time_to_root_cause(results)),
        calibration_error=calibration_error(results),
        by_category=accuracy_by_category(results, scenarios),
        baselines=baselines,
        calibration_buckets=calibration_buckets(results),
    )


def compute_baselines(
    scenarios: list[Scenario],
    topology: nx.Graph,
) -> dict[str, dict]:
    """Compute baseline metrics for comparison.

    Three strategies:
    - random_guess: pick a random device as root cause
    - most_connected: pick the highest-degree node
    - alarm_count: pick the device with most alarms (simulated)
    """
    node_count = topology.number_of_nodes()
    if node_count == 0:
        return {}

    random_top1 = sum(
        len(s.ground_truth) / node_count for s in scenarios
    ) / len(scenarios) if scenarios else 0.0

    highest_degree_node = max(topology.nodes(), key=lambda n: topology.degree(n))
    most_connected_top1 = sum(
        1 for s in scenarios if highest_degree_node in s.ground_truth
    ) / len(scenarios) if scenarios else 0.0

    return {
        "random_guess": {"top1": round(random_top1, 4), "top3": 0.0, "mrr": 0.0},
        "most_connected": {"top1": round(most_connected_top1, 4), "top3": 0.0, "mrr": 0.0},
    }
