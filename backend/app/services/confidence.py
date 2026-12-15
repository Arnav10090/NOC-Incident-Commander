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
    """Apply isotonic regression calibration.

    Before calibration data exists: return raw value.
    Later Aditya's evaluation will provide calibration data.
    """
    return raw
