# ABOUTME: TDD tests for the topology generator service.
# ABOUTME: Validates graph structure, device counts, naming, and schema roundtrip.

import networkx as nx

from app.schemas import DeviceType, LinkType
from app.schemas.topology import Device, Link, Topology
from app.services.topology_generator import (
    generate_topology,
    schema_to_topology,
    topology_to_schema,
)


class TestTopologyGenerator:
    def test_generates_connected_graph(self):
        graph = generate_topology()
        assert nx.is_connected(graph)

    def test_correct_device_counts(self):
        graph = generate_topology(
            num_core_routers=4,
            num_aggregation_switches=8,
            num_access_switches=16,
            num_servers_per_switch=2,
            num_olts=4,
        )
        types = [graph.nodes[n]["type"] for n in graph.nodes]
        assert types.count(DeviceType.ROUTER) == 4
        assert types.count(DeviceType.SWITCH) == 8 + 16
        assert types.count(DeviceType.SERVER) == 16 * 2
        assert types.count(DeviceType.OLT) == 4

    def test_core_routers_form_ring(self):
        graph = generate_topology(num_core_routers=4)
        core_nodes = [
            n for n in graph.nodes if graph.nodes[n]["type"] == DeviceType.ROUTER
        ]
        for node in core_nodes:
            core_neighbors = [
                nb for nb in graph.neighbors(node) if nb in core_nodes
            ]
            assert len(core_neighbors) >= 2, f"Core router {node} has < 2 core neighbors"

    def test_device_attributes(self):
        graph = generate_topology()
        for node_id, attrs in graph.nodes(data=True):
            assert "id" in attrs
            assert "name" in attrs
            assert "type" in attrs
            assert "status" in attrs
            assert attrs["id"] == node_id

    def test_link_attributes(self):
        graph = generate_topology()
        for u, v, attrs in graph.edges(data=True):
            assert "id" in attrs
            assert "source_id" in attrs
            assert "target_id" in attrs
            assert "type" in attrs
            assert "status" in attrs

    def test_device_naming_convention(self):
        graph = generate_topology(num_core_routers=2, num_aggregation_switches=2,
                                   num_access_switches=2, num_servers_per_switch=1,
                                   num_olts=1)
        names = [graph.nodes[n]["name"] for n in graph.nodes]
        assert any(name.startswith("CR-") for name in names)
        assert any(name.startswith("AGG-") for name in names)
        assert any(name.startswith("ACC-") for name in names)
        assert any(name.startswith("SRV-") for name in names)
        assert any(name.startswith("OLT-") for name in names)

    def test_redundant_paths(self):
        graph = generate_topology(num_core_routers=4, add_redundant_paths=True)
        core_nodes = [
            n for n in graph.nodes if graph.nodes[n]["type"] == DeviceType.ROUTER
        ]
        for core_node in core_nodes:
            remaining = graph.copy()
            remaining.remove_node(core_node)
            non_core = [n for n in remaining.nodes
                        if remaining.nodes[n]["type"] != DeviceType.POWER_FEED
                        and remaining.nodes[n]["type"] != DeviceType.DUCT]
            if non_core:
                subgraph = remaining.subgraph(non_core)
                assert nx.is_connected(subgraph), (
                    f"Removing core router {core_node} disconnects the network"
                )

    def test_shared_risk_groups(self):
        graph = generate_topology(add_shared_risk_groups=True)
        power_nodes = [
            n for n in graph.nodes if graph.nodes[n]["type"] == DeviceType.POWER_FEED
        ]
        assert len(power_nodes) > 0, "No power feed nodes found"
        for pwr in power_nodes:
            assert graph.degree(pwr) >= 2, (
                f"Power feed {pwr} should connect to multiple devices"
            )

    def test_topology_to_schema_roundtrip(self):
        original = generate_topology(num_core_routers=3, num_aggregation_switches=4,
                                      num_access_switches=6, num_servers_per_switch=1,
                                      num_olts=2)
        schema = topology_to_schema(original)
        assert isinstance(schema, Topology)
        assert len(schema.devices) == original.number_of_nodes()
        assert len(schema.links) == original.number_of_edges()

        restored = schema_to_topology(schema)
        assert restored.number_of_nodes() == original.number_of_nodes()
        assert restored.number_of_edges() == original.number_of_edges()

        for node_id in original.nodes:
            assert node_id in restored.nodes
            assert restored.nodes[node_id]["type"] == original.nodes[node_id]["type"]

    def test_schema_devices_match_pydantic(self):
        graph = generate_topology()
        schema = topology_to_schema(graph)
        for device in schema.devices:
            assert isinstance(device, Device)
            assert isinstance(device.type, DeviceType)

    def test_schema_links_match_pydantic(self):
        graph = generate_topology()
        schema = topology_to_schema(graph)
        for link in schema.links:
            assert isinstance(link, Link)
            assert isinstance(link.type, LinkType)

    def test_positions_assigned(self):
        graph = generate_topology()
        for node_id, attrs in graph.nodes(data=True):
            assert attrs.get("x") is not None, f"Node {node_id} missing x position"
            assert attrs.get("y") is not None, f"Node {node_id} missing y position"
