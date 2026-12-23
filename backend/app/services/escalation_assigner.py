# ABOUTME: Assigns escalation groups to on-shift engineers by expertise intersection.
# ABOUTME: Pure logic — no database, no async, no FastAPI. Takes pre-loaded dicts.

from __future__ import annotations

from datetime import datetime

from app.schemas import DeviceType, ExpertiseCategory

DEVICE_TYPE_TO_EXPERTISE: dict[DeviceType, ExpertiseCategory] = {
    DeviceType.ROUTER:     ExpertiseCategory.ROUTING,
    DeviceType.SWITCH:     ExpertiseCategory.SWITCHING,
    DeviceType.OLT:        ExpertiseCategory.OPTICAL,
    DeviceType.SERVER:     ExpertiseCategory.SERVERS,
    DeviceType.FIREWALL:   ExpertiseCategory.FIREWALL,
    DeviceType.POWER_FEED: ExpertiseCategory.POWER,
    DeviceType.DUCT:       ExpertiseCategory.INFRASTRUCTURE,
}


def get_on_shift_engineers(
    engineers: list[dict],
    shifts: list[dict],
    now: datetime,
) -> list[dict]:
    """Return engineers who have a shift covering the given datetime."""
    current_day = now.weekday()
    current_time = now.time()

    on_shift_ids: set[str] = set()
    for shift in shifts:
        if (shift["day_of_week"] == current_day
                and shift["start_time"] <= current_time < shift["end_time"]):
            on_shift_ids.add(shift["engineer_id"])

    return [eng for eng in engineers if eng["id"] in on_shift_ids]


def assign_groups(
    groups: list[dict],
    on_shift_engineers: list[dict],
    active_group_counts: dict[str, int],
    device_type_map: dict[str, str],
) -> dict[str, str]:
    """Assign each group to the best-matched on-shift engineer.

    Returns a mapping of group_id → engineer_id.
    """
    if not on_shift_engineers:
        return {}

    counts = dict(active_group_counts)
    for eng in on_shift_engineers:
        counts.setdefault(eng["id"], 0)

    assignments: dict[str, str] = {}

    for group in groups:
        skills_needed: set[str] = set()
        for device_id in group["device_ids"]:
            dt_str = device_type_map.get(device_id)
            if dt_str:
                try:
                    expertise = DEVICE_TYPE_TO_EXPERTISE.get(DeviceType(dt_str))
                    if expertise:
                        skills_needed.add(expertise)
                except ValueError:
                    pass

        scored: list[tuple[int, int, str]] = []
        for eng in on_shift_engineers:
            eng_expertise = set(eng["expertise"])
            score = len(eng_expertise & skills_needed)
            scored.append((-score, counts.get(eng["id"], 0), eng["id"]))

        scored.sort()
        best_id = scored[0][2]

        counts[best_id] = counts.get(best_id, 0) + 1
        assignments[group["id"]] = best_id

    return assignments
