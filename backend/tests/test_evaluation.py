# ABOUTME: Tests for evaluation metrics computation (accuracy, MRR, calibration).
# ABOUTME: Written before implementation following TDD red-green-refactor.

from app.schemas.incident import Candidate, SignalScores
from app.schemas.scenario import ScenarioResult, Scenario, FaultSpec, EvalSummary
from app.services.evaluation import (
    top1_accuracy,
    top3_accuracy,
    mean_reciprocal_rank,
    mean_time_to_root_cause,
    calibration_error,
    accuracy_by_category,
    compute_summary,
)


def _make_result(scenario_id: str, top1: bool, top3: bool, mrr: float,
                 confidence: float = 0.8, time_ms: int = 100) -> ScenarioResult:
    """Helper to create a ScenarioResult with minimal data."""
    dummy_signals = SignalScores(
        coverage=0.5, precision=0.5, time_first=0.5,
        silence=0.0, direct_evidence=0.5, change_correlation=0.0,
    )
    dummy_candidate = Candidate(
        device_id="CR-01", device_name="CR-01", device_type="router",
        rank=1, score=0.5, confidence=confidence, signals=dummy_signals,
    )
    return ScenarioResult(
        scenario_id=scenario_id, top1_match=top1, top3_match=top3,
        mrr=mrr, confidence=confidence, time_ms=time_ms,
        candidates=[dummy_candidate],
    )


def _make_scenario(scenario_id: str, category: str) -> Scenario:
    """Helper to create a minimal Scenario."""
    return Scenario(
        id=scenario_id, name=f"Test {scenario_id}", category=category,
        description="test", difficulty="easy",
        faults=[FaultSpec(device_id="CR-01", fault_type="down",
                          alarms=[{"alarm_type": "test", "severity": "critical"}])],
        ground_truth=["CR-01"],
    )


class TestEvalMetrics:
    def test_top1_accuracy_all_correct(self):
        """All top1_match=True gives accuracy = 1.0."""
        results = [_make_result(f"s-{i}", True, True, 1.0) for i in range(10)]
        assert top1_accuracy(results) == 1.0

    def test_top1_accuracy_half_correct(self):
        """5 of 10 correct gives accuracy = 0.5."""
        results = (
            [_make_result(f"s-{i}", True, True, 1.0) for i in range(5)]
            + [_make_result(f"s-{i}", False, False, 0.0) for i in range(5, 10)]
        )
        assert top1_accuracy(results) == 0.5

    def test_top1_accuracy_none_correct(self):
        """All top1_match=False gives accuracy = 0.0."""
        results = [_make_result(f"s-{i}", False, True, 0.5) for i in range(5)]
        assert top1_accuracy(results) == 0.0

    def test_top3_accuracy(self):
        """Top-3 accuracy counts top3_match."""
        results = [
            _make_result("s-0", False, True, 0.5),
            _make_result("s-1", True, True, 1.0),
            _make_result("s-2", False, False, 0.0),
        ]
        assert abs(top3_accuracy(results) - 2 / 3) < 0.01

    def test_mrr_computation(self):
        """Known MRR values: average of all mrr fields."""
        results = [
            _make_result("s-0", True, True, 1.0),
            _make_result("s-1", False, True, 0.5),
            _make_result("s-2", False, True, 0.333),
        ]
        expected = (1.0 + 0.5 + 0.333) / 3
        assert abs(mean_reciprocal_rank(results) - expected) < 0.01

    def test_mean_time_to_root_cause(self):
        """Average of time_ms values."""
        results = [
            _make_result("s-0", True, True, 1.0, time_ms=100),
            _make_result("s-1", True, True, 1.0, time_ms=200),
            _make_result("s-2", True, True, 1.0, time_ms=300),
        ]
        assert mean_time_to_root_cause(results) == 200.0

    def test_calibration_error_perfect(self):
        """When predicted confidence matches actual accuracy, error is small."""
        results = [_make_result(f"s-{i}", True, True, 1.0, confidence=0.9)
                    for i in range(10)]
        error = calibration_error(results)
        assert error < 0.2

    def test_accuracy_by_category(self):
        """Group results by scenario category and compute per-category metrics."""
        results = [
            _make_result("sf-01", True, True, 1.0),
            _make_result("sf-02", True, True, 1.0),
            _make_result("am-01", False, True, 0.5),
        ]
        scenarios = [
            _make_scenario("sf-01", "single_fault"),
            _make_scenario("sf-02", "single_fault"),
            _make_scenario("am-01", "ambiguous"),
        ]
        by_cat = accuracy_by_category(results, scenarios)

        assert "single_fault" in by_cat
        assert by_cat["single_fault"]["top1"] == 1.0
        assert "ambiguous" in by_cat
        assert by_cat["ambiguous"]["top1"] == 0.0

    def test_summary_has_all_fields(self):
        """EvalSummary has all required fields."""
        results = [_make_result("sf-01", True, True, 1.0)]
        scenarios = [_make_scenario("sf-01", "single_fault")]

        summary = compute_summary(results, scenarios)

        assert isinstance(summary, EvalSummary)
        assert hasattr(summary, "top1_accuracy")
        assert hasattr(summary, "top3_accuracy")
        assert hasattr(summary, "mean_mrr")
        assert hasattr(summary, "mean_mttr_ms")
        assert hasattr(summary, "calibration_error")
        assert hasattr(summary, "by_category")

    def test_empty_results(self):
        """Empty results return zeroed metrics."""
        assert top1_accuracy([]) == 0.0
        assert top3_accuracy([]) == 0.0
        assert mean_reciprocal_rank([]) == 0.0
        assert mean_time_to_root_cause([]) == 0.0
