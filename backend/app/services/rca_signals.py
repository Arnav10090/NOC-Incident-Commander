# ABOUTME: Individual signal computation functions for root-cause analysis.
# ABOUTME: Each function scores a candidate device on one dimension (0.0–1.0).

from datetime import datetime, timedelta

import networkx as nx

from app.schemas import DeviceType, LinkType
from app.schemas.alarm import Alarm

DIRECT_EVIDENCE_TYPES = frozenset({
    "link_down", "port_down", "device_unreachable",
    "power_failure", "hardware_fault", "interface_down",
    "server_unreachable", "device_degraded",
})

PRIMARY_FAULT_TYPES = frozenset({
    "device_unreachable", "power_failure", "hardware_fault",
    "server_unreachable", "device_degraded",
})


def _core_router_ids(graph: nx.Graph) -> set[str]:
    """Return the set of node IDs whose type is ROUTER (core routers)."""
    return {
        n for n, d in graph.nodes(data=True)
        if d.get("type") == DeviceType.ROUTER
    }


def _min_core_distance(node_id: str, graph: nx.Graph, core_routers: set[str]) -> int:
    """Minimum hops from node to any core router."""
    if node_id in core_routers:
        return 0
    min_dist = 999
    for cr in core_routers:
        try:
            d = nx.shortest_path_length(graph, node_id, cr)
            min_dist = min(min_dist, d)
        except nx.NetworkXNoPath:
            pass
    return min_dist


def blast_radius(candidate_id: str, graph: nx.Graph) -> set[str]:
    """Devices that lose all paths to any core router when candidate is removed.

    Returns the set of device IDs (excluding the candidate itself)
    that become disconnected from every core router.
    """
    core_routers = _core_router_ids(graph) - {candidate_id}
    if not core_routers:
        all_nodes = set(graph.nodes) - {candidate_id}
        return all_nodes

    reduced = graph.copy()
    reduced.remove_node(candidate_id)

    connected_to_core: set[str] = set()
    for cr in core_routers:
        connected_to_core.update(nx.node_connected_component(reduced, cr))

    return set(reduced.nodes) - connected_to_core


# ---------------------------------------------------------------------------
# Signal 1: Coverage  (weight 0.30)
# ---------------------------------------------------------------------------

def coverage(
    candidate_id: str,
    alarming_device_ids: set[str],
    graph: nx.Graph,
) -> float:
    """Fraction of alarming devices explained by the candidate.

    Uses max of two sub-signals:
    1. Blast-radius coverage: devices that lose ALL paths to core when
       candidate is removed (original signal).
    2. Influence-zone coverage: alarming 1-hop downstream neighbors.
       This handles redundant topologies where blast_radius is zero
       (e.g., dual-homed aggregation switches under a core router).
    """
    if not alarming_device_ids:
        return 0.0

    blast = blast_radius(candidate_id, graph)
    if candidate_id in alarming_device_ids:
        blast = blast | {candidate_id}
    isolated_alarming = alarming_device_ids & blast
    blast_cov = len(isolated_alarming) / len(alarming_device_ids)

    core_routers = _core_router_ids(graph)
    candidate_dist = _min_core_distance(candidate_id, graph, core_routers)
    candidate_type = graph.nodes[candidate_id].get("type")

    influenced = {candidate_id} if candidate_id in alarming_device_ids else set()
    for n in graph.neighbors(candidate_id):
        if n not in alarming_device_ids:
            continue
        edge_data = graph.edges[candidate_id, n]
        link_type = edge_data.get("type")
        if link_type == LinkType.POWER:
            if candidate_type == DeviceType.POWER_FEED:
                influenced.add(n)
        else:
            n_dist = _min_core_distance(n, graph, core_routers)
            if n_dist >= candidate_dist:
                influenced.add(n)

    influence_cov = len(influenced) / len(alarming_device_ids)
    return max(blast_cov, influence_cov)


# ---------------------------------------------------------------------------
# Signal 2: Precision  (weight 0.15)
# ---------------------------------------------------------------------------

def precision(
    candidate_id: str,
    alarming_device_ids: set[str],
    graph: nx.Graph,
) -> float:
    """1 - (healthy_downstream / total_downstream).

    High precision means the candidate's failure zone closely matches
    the actual alarm zone — few false positives.
    """
    blast = blast_radius(candidate_id, graph)
    if not blast:
        return 0.0

    healthy_in_blast = blast - alarming_device_ids
    return 1.0 - (len(healthy_in_blast) / len(blast))


# ---------------------------------------------------------------------------
# Signal 3: Time-first  (weight 0.15)
# ---------------------------------------------------------------------------

def time_first(
    candidate_id: str,
    alarms: list[Alarm],
) -> float:
    """1.0 if candidate's alarm is the earliest in the storm.

    Decays by seconds: score = max(0, 1 - (delay_seconds / 60)).
    If candidate has no alarm, return 0.0.
    """
    if not alarms:
        return 0.0

    candidate_alarms = [a for a in alarms if a.device_id == candidate_id]
    if not candidate_alarms:
        return 0.0

    earliest_storm = min(a.timestamp for a in alarms)
    earliest_candidate = min(a.timestamp for a in candidate_alarms)
    delay = (earliest_candidate - earliest_storm).total_seconds()
    return max(0.0, 1.0 - (delay / 60.0))


# ---------------------------------------------------------------------------
# Signal 4: Silence  (weight 0.10)
# ---------------------------------------------------------------------------

def silence(
    candidate_id: str,
    alarming_device_ids: set[str],
    graph: nx.Graph,
) -> float:
    """1.0 if candidate has NO alarm but is a neighbor of alarming devices.

    0.0 if candidate has an alarm or is not adjacent to alarm zone.
    """
    if candidate_id in alarming_device_ids:
        return 0.0

    neighbors = set(graph.neighbors(candidate_id))
    if neighbors & alarming_device_ids:
        return 1.0

    return 0.0


# ---------------------------------------------------------------------------
# Signal 5: Direct Evidence  (weight 0.20)
# ---------------------------------------------------------------------------

def direct_evidence(
    candidate_id: str,
    alarms: list[Alarm],
) -> float:
    """Score indicating whether the candidate's own alarm points to a fault.

    Primary fault types (device_unreachable, power_failure, hardware_fault,
    server_unreachable, device_degraded) score 1.0 — they directly identify
    the device as the origin.

    Secondary types (link_down, port_down, interface_down) score 0.6 — they
    indicate impact but are also common on downstream devices.
    """
    best = 0.0
    for alarm in alarms:
        if alarm.device_id == candidate_id and alarm.alarm_type in DIRECT_EVIDENCE_TYPES:
            if alarm.alarm_type in PRIMARY_FAULT_TYPES:
                return 1.0
            best = max(best, 0.6)
    return best


# ---------------------------------------------------------------------------
# Signal 6: Change Correlation  (weight 0.10)
# ---------------------------------------------------------------------------

def change_correlation(
    candidate_id: str,
    recent_changes: list[dict],
    storm_time: datetime,
) -> float:
    """1.0 if a config/firmware change happened on this device ≤60 min before the storm.

    Each entry in recent_changes has: {device_id, change_type, timestamp}.
    """
    cutoff = storm_time - timedelta(minutes=60)
    for change in recent_changes:
        if (change["device_id"] == candidate_id
                and cutoff <= change["timestamp"] <= storm_time):
            return 1.0
    return 0.0
