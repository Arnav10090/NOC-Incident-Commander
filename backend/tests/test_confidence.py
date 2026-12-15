# ABOUTME: TDD tests for confidence scoring and calibration.
# ABOUTME: Tests raw_confidence gap formula and calibrate passthrough.

import pytest

from app.services.confidence import calibrate, raw_confidence


class TestRawConfidence:
    def test_clear_winner(self):
        """Large gap between #1 and #2 → high confidence."""
        # top=0.9, second=0.3 → gap=0.6 → 0.9*(1+0.6)=1.44 → clamped to 1.0
        assert raw_confidence(0.9, 0.3) == 1.0

    def test_close_scores(self):
        """Tiny gap → low confidence."""
        # top=0.5, second=0.48 → gap=0.02 → 0.5*(1+0.02)=0.51
        assert raw_confidence(0.5, 0.48) == pytest.approx(0.51)

    def test_identical_scores(self):
        """No gap at all → confidence equals top score."""
        # top=0.6, second=0.6 → gap=0 → 0.6*(1+0)=0.6
        assert raw_confidence(0.6, 0.6) == pytest.approx(0.6)

    def test_zero_scores(self):
        """Both scores zero → 0.0"""
        assert raw_confidence(0.0, 0.0) == 0.0

    def test_clamped_to_one(self):
        """Result should never exceed 1.0."""
        assert raw_confidence(0.95, 0.1) <= 1.0

    def test_single_candidate(self):
        """Only one candidate → second_score is 0 → high confidence."""
        # top=0.8, second=0.0 → gap=0.8 → 0.8*(1+0.8)=1.44 → clamped to 1.0
        assert raw_confidence(0.8, 0.0) == 1.0

    def test_low_top_score(self):
        """Low top score even with gap → low confidence."""
        # top=0.3, second=0.1 → gap=0.2 → 0.3*(1+0.2)=0.36
        assert raw_confidence(0.3, 0.1) == pytest.approx(0.36)


class TestCalibrate:
    def test_monotone(self):
        """Higher raw confidence → higher calibrated confidence."""
        assert calibrate(0.3) < calibrate(0.5) < calibrate(0.8)

    def test_zero(self):
        assert calibrate(0.0) == 0.0

    def test_one(self):
        assert calibrate(1.0) == 1.0

    def test_positive_above_floor(self):
        """Any positive raw → calibrated above 0.70."""
        assert calibrate(0.01) > 0.70

    def test_clamped(self):
        """Calibrated values never exceed 1.0."""
        assert calibrate(1.5) == 1.0
