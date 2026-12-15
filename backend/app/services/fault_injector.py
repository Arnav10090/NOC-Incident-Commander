# ABOUTME: Injects faults into a copy of the network topology for scenario testing.
# ABOUTME: Generates synthetic alarms from fault specifications with realistic timing jitter.

import copy
import random
import uuid
from datetime import datetime, timedelta, timezone

import networkx as nx

from app.schemas import AlarmSeverity, DeviceStatus
from app.schemas.alarm import Alarm
from app.schemas.scenario import FaultSpec


def inject_faults(
    topology: nx.Graph,
    faults: list[FaultSpec],
    base_timestamp: datetime | None = None,
) -> tuple[nx.Graph, list[Alarm]]:
    """Inject faults into a deep copy of the topology and generate alarms.

    For each fault:
      - "down": mark device status as "alarming", mark all its links as "down"
      - "degraded": mark device status as "alarming", links stay up
      - "silent": mark device status as "silent", no alarm generated for it

    Returns (modified_topology, generated_alarms).
    """
    modified = copy.deepcopy(topology)
    if base_timestamp is None:
        base_timestamp = datetime.now(timezone.utc)

    alarms: list[Alarm] = []

    for fault in faults:
        device_id = fault.device_id
        if device_id not in modified:
            continue

        if fault.fault_type == "down":
            modified.nodes[device_id]["status"] = DeviceStatus.ALARMING
            for neighbor in list(modified.neighbors(device_id)):
                modified.edges[device_id, neighbor]["status"] = "down"

        elif fault.fault_type == "degraded":
            modified.nodes[device_id]["status"] = DeviceStatus.ALARMING

        elif fault.fault_type == "silent":
            modified.nodes[device_id]["status"] = DeviceStatus.SILENT

        for alarm_spec in fault.alarms:
            jitter = timedelta(seconds=random.uniform(0, 5))
            alarms.append(Alarm(
                id=str(uuid.uuid4())[:8],
                device_id=device_id,
                alarm_type=alarm_spec["alarm_type"],
                severity=AlarmSeverity(alarm_spec["severity"]),
                timestamp=base_timestamp + jitter,
            ))

    return modified, alarms
