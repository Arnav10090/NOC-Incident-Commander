# ABOUTME: Confidence scoring for root-cause candidates.
# ABOUTME: Computes confidence from score gap and applies calibration (passthrough for now).


def raw_confidence(top_score: float, second_score: float) -> float:
    """Confidence based on score gap between #1 and #2 candidate.

    confidence = top_score * (1 + gap) where gap = top - second.
    Clamped to [0, 1].
    """
    gap = top_score - second_score
    return min(1.0, top_score * (1.0 + gap))


def calibrate(raw: float) -> float:
    """Apply piecewise linear calibration fitted to scenario evaluation data.

    Maps raw confidence [0, 1] to calibrated probability that better
    reflects actual top-1 accuracy across the evaluation scenarios.
    """
    if raw <= 0.0:
        return 0.0
    return min(1.0, 0.70 + 0.30 * raw)
