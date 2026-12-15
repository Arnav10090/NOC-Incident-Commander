# ABOUTME: Tests for fault injection into network topologies.
# ABOUTME: Written before implementation following TDD red-green-refactor.

from datetime import datetime, timezone

import networkx as nx

from app.schemas import AlarmSeverity, DeviceStatus, DeviceType, LinkType
from app.schemas.scenario import FaultSpec
from app.services.fault_injector import inject_faults


def _make_test_topology() -> nx.Graph:
    """Build a small test topology: CR-01 → AGG-01 → ACC-01 → SRV-01."""
    g = nx.Graph()
    g.add_node("CR-01", id="CR-01", name="CR-01", type=DeviceType.ROUTER,
               status=DeviceStatus.HEALTHY, x=0.0, y=0.0)
    g.add_node("AGG-01", id="AGG-01", name="AGG-01", type=DeviceType.SWITCH,
               status=DeviceStatus.HEALTHY, x=0.0, y=100.0)
    g.add_node("ACC-01", id="ACC-01", name="ACC-01", type=DeviceType.SWITCH,
               status=DeviceStatus.HEALTHY, x=0.0, y=200.0)
    g.add_node("SRV-01", id="SRV-01", name="SRV-01", type=DeviceType.SERVER,
               status=DeviceStatus.HEALTHY, x=0.0, y=300.0)

    g.add_edge("CR-01", "AGG-01", id="link-CR01-AGG01", source_id="CR-01",
               target_id="AGG-01", type=LinkType.PHYSICAL, status="up")
    g.add_edge("AGG-01", "ACC-01", id="link-AGG01-ACC01", source_id="AGG-01",
               target_id="ACC-01", type=LinkType.PHYSICAL, status="up")
    g.add_edge("ACC-01", "SRV-01", id="link-ACC01-SRV01", source_id="ACC-01",
               target_id="SRV-01", type=LinkType.PHYSICAL, status="up")
    return g


class TestFaultInjector:
    def test_down_fault_marks_device_alarming(self):
        """Device with 'down' fault gets status = 'alarming'."""
        topo = _make_test_topology()
        faults = [FaultSpec(device_id="CR-01", fault_type="down",
                            alarms=[{"alarm_type": "device_unreachable",
                                     "severity": "critical"}])]

        modified, alarms = inject_faults(topo, faults)

        assert modified.nodes["CR-01"]["status"] == DeviceStatus.ALARMING

    def test_down_fault_marks_links_down(self):
        """Links connected to a 'down' device get status = 'down'."""
        topo = _make_test_topology()
        faults = [FaultSpec(device_id="CR-01", fault_type="down",
                            alarms=[{"alarm_type": "device_unreachable",
                                     "severity": "critical"}])]

        modified, _ = inject_faults(topo, faults)

        edge_data = modified.edges["CR-01", "AGG-01"]
        assert edge_data["status"] == "down"

    def test_degraded_fault_marks_device_alarming_links_stay_up(self):
        """'degraded' fault marks device alarming but links stay up."""
        topo = _make_test_topology()
        faults = [FaultSpec(device_id="AGG-01", fault_type="degraded",
                            alarms=[{"alarm_type": "link_down",
                                     "severity": "critical"}])]

        modified, _ = inject_faults(topo, faults)

        assert modified.nodes["AGG-01"]["status"] == DeviceStatus.ALARMING
        assert modified.edges["CR-01", "AGG-01"]["status"] == "up"
        assert modified.edges["AGG-01", "ACC-01"]["status"] == "up"

    def test_silent_fault_no_alarm(self):
        """'silent' fault sets device status to 'silent', no alarm generated."""
        topo = _make_test_topology()
        faults = [FaultSpec(device_id="CR-01", fault_type="silent", alarms=[])]

        modified, alarms = inject_faults(topo, faults)

        assert modified.nodes["CR-01"]["status"] == DeviceStatus.SILENT
        cr01_alarms = [a for a in alarms if a.device_id == "CR-01"]
        assert len(cr01_alarms) == 0

    def test_alarm_timestamps_have_jitter(self):
        """Generated alarms have slightly different timestamps."""
        topo = _make_test_topology()
        faults = [
            FaultSpec(device_id="CR-01", fault_type="down",
                      alarms=[{"alarm_type": "device_unreachable", "severity": "critical"}]),
            FaultSpec(device_id="AGG-01", fault_type="degraded",
                      alarms=[{"alarm_type": "link_down", "severity": "critical"}]),
            FaultSpec(device_id="ACC-01", fault_type="degraded",
                      alarms=[{"alarm_type": "link_down", "severity": "major"}]),
        ]

        _, alarms = inject_faults(topo, faults)

        timestamps = [a.timestamp for a in alarms]
        assert len(timestamps) == 3
        assert len(set(timestamps)) >= 2, "Expected jitter: not all timestamps should be identical"

    def test_topology_is_deep_copied(self):
        """Original topology is not modified by injection."""
        topo = _make_test_topology()
        original_status = topo.nodes["CR-01"]["status"]
        faults = [FaultSpec(device_id="CR-01", fault_type="down",
                            alarms=[{"alarm_type": "device_unreachable",
                                     "severity": "critical"}])]

        inject_faults(topo, faults)

        assert topo.nodes["CR-01"]["status"] == original_status

    def test_correct_alarm_count(self):
        """Number of generated alarms matches sum of fault alarm specs."""
        topo = _make_test_topology()
        faults = [
            FaultSpec(device_id="CR-01", fault_type="down",
                      alarms=[{"alarm_type": "device_unreachable", "severity": "critical"}]),
            FaultSpec(device_id="AGG-01", fault_type="degraded",
                      alarms=[{"alarm_type": "link_down", "severity": "critical"},
                              {"alarm_type": "interface_error", "severity": "major"}]),
            FaultSpec(device_id="ACC-01", fault_type="degraded",
                      alarms=[{"alarm_type": "link_down", "severity": "major"}]),
        ]

        _, alarms = inject_faults(topo, faults)

        assert len(alarms) == 4

    def test_alarm_fields_populated(self):
        """Each generated alarm has id, device_id, alarm_type, severity, timestamp."""
        topo = _make_test_topology()
        faults = [FaultSpec(device_id="CR-01", fault_type="down",
                            alarms=[{"alarm_type": "device_unreachable",
                                     "severity": "critical"}])]

        _, alarms = inject_faults(topo, faults)

        assert len(alarms) == 1
        a = alarms[0]
        assert a.id
        assert a.device_id == "CR-01"
        assert a.alarm_type == "device_unreachable"
        assert a.severity == AlarmSeverity.CRITICAL
        assert a.timestamp is not None

    def test_custom_base_timestamp(self):
        """When base_timestamp is provided, all alarms are near that time."""
        topo = _make_test_topology()
        base = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        faults = [FaultSpec(device_id="CR-01", fault_type="down",
                            alarms=[{"alarm_type": "device_unreachable",
                                     "severity": "critical"}])]

        _, alarms = inject_faults(topo, faults, base_timestamp=base)

        for a in alarms:
            diff = abs((a.timestamp - base).total_seconds())
            assert diff <= 5.0, f"Alarm timestamp too far from base: {diff}s"
