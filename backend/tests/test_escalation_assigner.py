# ABOUTME: TDD tests for the escalation assignment algorithm.
# ABOUTME: Tests expertise intersection scoring, tie-breaking by load, and shift filtering.

from datetime import datetime, time

from app.schemas import DeviceType, ExpertiseCategory
from app.services.escalation_assigner import (
    DEVICE_TYPE_TO_EXPERTISE,
    assign_groups,
    get_on_shift_engineers,
)


def make_engineer(id, name, expertise, active_groups=0):
    return {"id": id, "name": name, "expertise": expertise, "phone": "+910000000000",
            "email": f"{name}@test.com", "emergency_contact": "+910000000001", "is_active": True}


def make_shift(engineer_id, day, start, end):
    return {"id": f"shift-{engineer_id}", "engineer_id": engineer_id,
            "day_of_week": day, "start_time": start, "end_time": end}


def make_group(id, device_ids, root_cause_type=None):
    return {"id": id, "device_ids": device_ids, "incident_ids": ["inc-1"],
            "root_cause_id": device_ids[0] if device_ids else None,
            "root_cause_type": root_cause_type, "severity": "critical"}


# ===========================================================================
# Tests: assign_groups — expertise intersection scoring
# ===========================================================================

class TestAssignGroups:
    def test_highest_intersection_wins(self):
        """Amit [routing, switching, servers] beats Ravi [routing, switching] for a group
        needing {routing, switching, servers} — 3 > 2."""
        ravi = make_engineer("ravi", "Ravi", ["routing", "switching"])
        amit = make_engineer("amit", "Amit", ["routing", "switching", "servers"])
        group = make_group("g1", ["R-01", "SW-01", "SRV-01"])
        device_type_map = {"R-01": "router", "SW-01": "switch", "SRV-01": "server"}

        result = assign_groups(
            [group], [ravi, amit],
            active_group_counts={"ravi": 0, "amit": 0},
            device_type_map=device_type_map,
        )

        assert result["g1"] == "amit"

    def test_tie_broken_by_least_loaded(self):
        """Both match 2, but Amit has 0 active groups vs Ravi's 1 — Amit wins."""
        ravi = make_engineer("ravi", "Ravi", ["routing", "switching"])
        amit = make_engineer("amit", "Amit", ["routing", "switching"])
        group = make_group("g1", ["R-01", "SW-01"])
        device_type_map = {"R-01": "router", "SW-01": "switch"}

        result = assign_groups(
            [group], [ravi, amit],
            active_group_counts={"ravi": 1, "amit": 0},
            device_type_map=device_type_map,
        )

        assert result["g1"] == "amit"

    def test_nobody_matches_least_loaded_gets_it(self):
        """Group needs {optical}, nobody has it — least loaded on-shift engineer gets it."""
        ravi = make_engineer("ravi", "Ravi", ["routing", "switching"])
        amit = make_engineer("amit", "Amit", ["routing", "servers"])
        group = make_group("g1", ["OLT-01"])
        device_type_map = {"OLT-01": "olt"}

        result = assign_groups(
            [group], [ravi, amit],
            active_group_counts={"ravi": 1, "amit": 0},
            device_type_map=device_type_map,
        )

        assert result["g1"] == "amit"

    def test_all_groups_to_one_engineer(self):
        """3 routing groups, only Ravi has routing — Ravi gets all 3."""
        ravi = make_engineer("ravi", "Ravi", ["routing"])
        priya = make_engineer("priya", "Priya", ["firewall"])
        groups = [
            make_group("g1", ["R-01"]),
            make_group("g2", ["R-02"]),
            make_group("g3", ["R-03"]),
        ]
        device_type_map = {"R-01": "router", "R-02": "router", "R-03": "router"}

        result = assign_groups(
            groups, [ravi, priya],
            active_group_counts={"ravi": 0, "priya": 0},
            device_type_map=device_type_map,
        )

        assert result["g1"] == "ravi"
        assert result["g2"] == "ravi"
        assert result["g3"] == "ravi"

    def test_multiple_groups_load_balances(self):
        """3 groups, Ravi and Amit both match — assignments spread across both."""
        ravi = make_engineer("ravi", "Ravi", ["routing", "switching"])
        amit = make_engineer("amit", "Amit", ["routing", "switching"])
        groups = [
            make_group("g1", ["R-01"]),
            make_group("g2", ["R-02"]),
            make_group("g3", ["R-03"]),
        ]
        device_type_map = {"R-01": "router", "R-02": "router", "R-03": "router"}

        result = assign_groups(
            groups, [ravi, amit],
            active_group_counts={"ravi": 0, "amit": 0},
            device_type_map=device_type_map,
        )

        assert len(result) == 3
        ravi_count = sum(1 for v in result.values() if v == "ravi")
        amit_count = sum(1 for v in result.values() if v == "amit")
        assert ravi_count >= 1
        assert amit_count >= 1

    def test_no_engineers_on_shift(self):
        """Empty engineer list → returns empty assignment."""
        group = make_group("g1", ["R-01"])
        device_type_map = {"R-01": "router"}

        result = assign_groups(
            [group], [],
            active_group_counts={},
            device_type_map=device_type_map,
        )

        assert result == {}


# ===========================================================================
# Tests: get_on_shift_engineers
# ===========================================================================

class TestGetOnShiftEngineers:
    def test_get_on_shift_engineers(self):
        """3 engineers, 2 have shifts covering now → returns 2."""
        ravi = make_engineer("ravi", "Ravi", ["routing"])
        amit = make_engineer("amit", "Amit", ["servers"])
        priya = make_engineer("priya", "Priya", ["firewall"])

        now = datetime(2026, 12, 21, 10, 0, 0)  # Monday (weekday=0), 10:00 AM
        shifts = [
            make_shift("ravi", 0, time(8, 0), time(16, 0)),
            make_shift("amit", 0, time(8, 0), time(16, 0)),
            make_shift("priya", 0, time(16, 0), time(23, 0)),
        ]

        result = get_on_shift_engineers([ravi, amit, priya], shifts, now)

        assert len(result) == 2
        ids = {e["id"] for e in result}
        assert ids == {"ravi", "amit"}

    def test_get_on_shift_filters_by_day(self):
        """Shift for Monday, today is Tuesday → not on shift."""
        ravi = make_engineer("ravi", "Ravi", ["routing"])

        now = datetime(2026, 12, 22, 10, 0, 0)  # Tuesday (weekday=1), 10:00 AM
        shifts = [
            make_shift("ravi", 0, time(8, 0), time(16, 0)),  # Monday shift only
        ]

        result = get_on_shift_engineers([ravi], shifts, now)

        assert len(result) == 0


# ===========================================================================
# Tests: DEVICE_TYPE_TO_EXPERTISE mapping completeness
# ===========================================================================

class TestDeviceTypeMapping:
    def test_device_type_to_expertise_covers_all(self):
        """Every DeviceType value has a mapping in DEVICE_TYPE_TO_EXPERTISE."""
        for dt in DeviceType:
            assert dt in DEVICE_TYPE_TO_EXPERTISE, (
                f"DeviceType.{dt.name} has no expertise mapping"
            )
