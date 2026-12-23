# ABOUTME: Groups related incidents using Union-Find and topology neighbor checks.
# ABOUTME: Pure logic — no database, no async, no FastAPI. Takes pre-loaded dicts.

from __future__ import annotations

import networkx as nx

DEVICE_TYPE_TO_EXPERTISE = {
    "router": "routing",
    "switch": "switching",
    "olt": "optical",
    "server": "servers",
    "firewall": "firewall",
    "power_feed": "power",
    "duct": "infrastructure",
}

SEVERITY_ORDER = {
    "critical": 4,
    "major": 3,
    "minor": 2,
    "warning": 1,
}


class UnionFind:
    def __init__(self) -> None:
        self._parent: dict[str, str] = {}
        self._rank: dict[str, int] = {}

    def find(self, x: str) -> str:
        if x not in self._parent:
            self._parent[x] = x
            self._rank[x] = 0
        if self._parent[x] != x:
            self._parent[x] = self.find(self._parent[x])
        return self._parent[x]

    def union(self, x: str, y: str) -> None:
        rx, ry = self.find(x), self.find(y)
        if rx == ry:
            return
        if self._rank[rx] < self._rank[ry]:
            rx, ry = ry, rx
        self._parent[ry] = rx
        if self._rank[rx] == self._rank[ry]:
            self._rank[rx] += 1

    def groups(self) -> dict[str, list[str]]:
        result: dict[str, list[str]] = {}
        for x in self._parent:
            root = self.find(x)
            result.setdefault(root, []).append(x)
        return result


def filter_resolved(incidents: list[dict]) -> list[dict]:
    return [inc for inc in incidents if inc["status"] not in ("approved", "rejected")]


def cooldown_check(
    new_incidents: list[dict],
    active_groups: list[dict],
    storm_map: dict[str, dict],
    candidate_map: dict[str, dict],
) -> tuple[list[dict], list[dict]]:
    added: list[dict] = []
    remaining: list[dict] = []

    for inc in new_incidents:
        storm = storm_map.get(inc["storm_id"], {})
        inc_device_ids = set(storm.get("device_ids", []))
        inc_candidate = candidate_map.get(inc["id"])
        inc_rca_id = inc_candidate["device_id"] if inc_candidate else None

        matched = False
        for group in active_groups:
            group_device_ids = set(group["device_ids"])
            if inc_device_ids & group_device_ids:
                matched = True
            elif inc_rca_id and inc_rca_id == group.get("root_cause_id"):
                matched = True

            if matched:
                group["incident_ids"] = [*group["incident_ids"], inc["id"]]
                group["device_ids"] = sorted(set(group["device_ids"]) | inc_device_ids)
                added.append(inc)
                break

        if not matched:
            remaining.append(inc)

    return added, remaining


def group_incidents(
    incidents: list[dict],
    storm_map: dict[str, dict],
    candidate_map: dict[str, dict],
    topology_graph: nx.Graph,
) -> list[dict]:
    if not incidents:
        return []

    uf = UnionFind()
    inc_devices: dict[str, set[str]] = {}
    inc_rca: dict[str, str | None] = {}

    for inc in incidents:
        uf.find(inc["id"])
        storm = storm_map.get(inc["storm_id"], {})
        inc_devices[inc["id"]] = set(storm.get("device_ids", []))
        candidate = candidate_map.get(inc["id"])
        inc_rca[inc["id"]] = candidate["device_id"] if candidate else None

    for i in range(len(incidents)):
        for j in range(i + 1, len(incidents)):
            id_i = incidents[i]["id"]
            id_j = incidents[j]["id"]

            if inc_devices[id_i] & inc_devices[id_j]:
                uf.union(id_i, id_j)
                continue

            rca_i = inc_rca[id_i]
            rca_j = inc_rca[id_j]

            if rca_i and rca_j and rca_i == rca_j:
                uf.union(id_i, id_j)
                continue

            if (rca_i and rca_j
                    and rca_i in topology_graph and rca_j in topology_graph
                    and topology_graph.has_edge(rca_i, rca_j)):
                uf.union(id_i, id_j)

    inc_lookup = {inc["id"]: inc for inc in incidents}
    result: list[dict] = []

    for _root, member_ids in uf.groups().items():
        all_devices: set[str] = set()
        for mid in member_ids:
            all_devices |= inc_devices[mid]

        best_candidate: dict | None = None
        best_confidence = -1.0
        for mid in member_ids:
            candidate = candidate_map.get(mid)
            if candidate and candidate["confidence"] > best_confidence:
                best_confidence = candidate["confidence"]
                best_candidate = candidate

        if best_candidate:
            root_cause_id = best_candidate["device_id"]
            root_cause_type = best_candidate["device_type"]
            category = DEVICE_TYPE_TO_EXPERTISE.get(root_cause_type, "infrastructure")
        else:
            root_cause_id = None
            root_cause_type = None
            type_counts: dict[str, int] = {}
            for dev_id in all_devices:
                if dev_id in topology_graph:
                    dtype = topology_graph.nodes[dev_id].get("type", "switch")
                    mapped = DEVICE_TYPE_TO_EXPERTISE.get(dtype, "infrastructure")
                    type_counts[mapped] = type_counts.get(mapped, 0) + 1
            category = max(type_counts, key=type_counts.get) if type_counts else "infrastructure"

        best_severity = "warning"
        for mid in member_ids:
            sev = inc_lookup[mid].get("severity", "warning")
            if SEVERITY_ORDER.get(sev, 0) > SEVERITY_ORDER.get(best_severity, 0):
                best_severity = sev

        result.append({
            "incident_ids": sorted(member_ids),
            "device_ids": sorted(all_devices),
            "root_cause_id": root_cause_id,
            "root_cause_type": root_cause_type,
            "category": category,
            "severity": best_severity,
        })

    return result
