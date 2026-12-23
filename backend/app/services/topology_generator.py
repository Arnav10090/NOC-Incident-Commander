# ABOUTME: Generates a synthetic telecom network topology using NetworkX.
# ABOUTME: Provides conversion between NetworkX graphs and Pydantic schemas.

import uuid

import networkx as nx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas import DeviceStatus, DeviceType, LinkType
from app.schemas.topology import Device, Link, Topology


async def load_topology_graph(db: AsyncSession) -> nx.Graph:
    """Load devices and links from the database and rebuild the NetworkX graph."""
    from app.models.topology import DeviceModel, LinkModel

    devices_result = await db.execute(select(DeviceModel))
    devices = devices_result.scalars().all()
    links_result = await db.execute(select(LinkModel))
    links = links_result.scalars().all()

    topo = Topology(
        devices=[
            Device(id=d.id, name=d.name, type=d.type, status=d.status,
                   x=d.x, y=d.y, metadata=d.metadata_ or {})
            for d in devices
        ],
        links=[
            Link(id=lk.id, source_id=lk.source_id, target_id=lk.target_id,
                 type=lk.type, status=lk.status)
            for lk in links
        ],
    )
    return schema_to_topology(topo)


def _make_id() -> str:
    return str(uuid.uuid4())[:8]


def generate_topology(
    num_core_routers: int = 4,
    num_aggregation_switches: int = 8,
    num_access_switches: int = 16,
    num_servers_per_switch: int = 2,
    num_olts: int = 4,
    add_redundant_paths: bool = True,
    add_shared_risk_groups: bool = True,
) -> nx.Graph:
    """
    Generate a realistic telecom topology.

    Structure:
    - Core routers in a ring (redundant backbone)
    - Aggregation switches connected to 1-2 core routers
    - Access switches connected to 1 aggregation switch
    - Servers hanging off access switches
    - OLTs connected to aggregation layer
    - Optional: shared power feeds, shared duct groups
    """
    graph = nx.Graph()

    core_ids = []
    agg_ids = []
    acc_ids = []
    srv_ids = []
    olt_ids = []

    # Layer 0: core routers in a ring
    for i in range(num_core_routers):
        node_id = f"CR-{i + 1:02d}"
        graph.add_node(
            node_id,
            id=node_id,
            name=node_id,
            type=DeviceType.ROUTER,
            status=DeviceStatus.HEALTHY,
            x=200.0 + i * (600.0 / max(num_core_routers - 1, 1)),
            y=50.0,
        )
        core_ids.append(node_id)

    # Ring edges between core routers
    for i in range(num_core_routers):
        src = core_ids[i]
        dst = core_ids[(i + 1) % num_core_routers]
        link_id = f"link-{src}-{dst}"
        graph.add_edge(
            src, dst,
            id=link_id,
            source_id=src,
            target_id=dst,
            type=LinkType.PHYSICAL,
            status="up",
        )

    # Layer 1: aggregation switches, each connected to 1-2 core routers
    for i in range(num_aggregation_switches):
        node_id = f"AGG-{i + 1:02d}"
        graph.add_node(
            node_id,
            id=node_id,
            name=node_id,
            type=DeviceType.SWITCH,
            status=DeviceStatus.HEALTHY,
            x=100.0 + i * (800.0 / max(num_aggregation_switches - 1, 1)),
            y=200.0,
        )
        agg_ids.append(node_id)

        primary_core = core_ids[i % num_core_routers]
        link_id = f"link-{node_id}-{primary_core}"
        graph.add_edge(
            node_id, primary_core,
            id=link_id,
            source_id=node_id,
            target_id=primary_core,
            type=LinkType.PHYSICAL,
            status="up",
        )

        if add_redundant_paths:
            secondary_core = core_ids[(i + 1) % num_core_routers]
            if secondary_core != primary_core:
                link_id = f"link-{node_id}-{secondary_core}"
                graph.add_edge(
                    node_id, secondary_core,
                    id=link_id,
                    source_id=node_id,
                    target_id=secondary_core,
                    type=LinkType.PHYSICAL,
                    status="up",
                )

    # Layer 2: access switches, each connected to 1 aggregation switch
    for i in range(num_access_switches):
        node_id = f"ACC-{i + 1:02d}"
        graph.add_node(
            node_id,
            id=node_id,
            name=node_id,
            type=DeviceType.SWITCH,
            status=DeviceStatus.HEALTHY,
            x=50.0 + i * (900.0 / max(num_access_switches - 1, 1)),
            y=350.0,
        )
        acc_ids.append(node_id)

        parent_agg = agg_ids[i % num_aggregation_switches]
        link_id = f"link-{node_id}-{parent_agg}"
        graph.add_edge(
            node_id, parent_agg,
            id=link_id,
            source_id=node_id,
            target_id=parent_agg,
            type=LinkType.PHYSICAL,
            status="up",
        )

    # Layer 3: servers hanging off access switches
    srv_counter = 0
    for i, acc_id in enumerate(acc_ids):
        for j in range(num_servers_per_switch):
            srv_counter += 1
            node_id = f"SRV-{srv_counter:02d}"
            graph.add_node(
                node_id,
                id=node_id,
                name=node_id,
                type=DeviceType.SERVER,
                status=DeviceStatus.HEALTHY,
                x=graph.nodes[acc_id]["x"] + (j - (num_servers_per_switch - 1) / 2) * 40.0,
                y=500.0,
            )
            srv_ids.append(node_id)

            link_id = f"link-{node_id}-{acc_id}"
            graph.add_edge(
                node_id, acc_id,
                id=link_id,
                source_id=node_id,
                target_id=acc_id,
                type=LinkType.PHYSICAL,
                status="up",
            )

    # OLTs connected to aggregation layer
    for i in range(num_olts):
        node_id = f"OLT-{i + 1:02d}"
        graph.add_node(
            node_id,
            id=node_id,
            name=node_id,
            type=DeviceType.OLT,
            status=DeviceStatus.HEALTHY,
            x=100.0 + i * (800.0 / max(num_olts - 1, 1)),
            y=200.0 + 60.0,
        )
        olt_ids.append(node_id)

        parent_agg = agg_ids[i % num_aggregation_switches]
        link_id = f"link-{node_id}-{parent_agg}"
        graph.add_edge(
            node_id, parent_agg,
            id=link_id,
            source_id=node_id,
            target_id=parent_agg,
            type=LinkType.LOGICAL,
            status="up",
        )

    # Shared risk groups: power feeds connected to multiple devices
    if add_shared_risk_groups:
        num_power_feeds = max(2, num_aggregation_switches // 4)
        for i in range(num_power_feeds):
            node_id = f"PWR-{i + 1:02d}"
            graph.add_node(
                node_id,
                id=node_id,
                name=node_id,
                type=DeviceType.POWER_FEED,
                status=DeviceStatus.HEALTHY,
                x=200.0 + i * (600.0 / max(num_power_feeds - 1, 1)),
                y=120.0,
            )

            # Each power feed serves a group of aggregation switches
            group_size = max(2, num_aggregation_switches // num_power_feeds)
            start_idx = i * group_size
            for j in range(group_size):
                agg_idx = (start_idx + j) % num_aggregation_switches
                target = agg_ids[agg_idx]
                link_id = f"link-{node_id}-{target}"
                if not graph.has_edge(node_id, target):
                    graph.add_edge(
                        node_id, target,
                        id=link_id,
                        source_id=node_id,
                        target_id=target,
                        type=LinkType.POWER,
                        status="up",
                    )

    return graph


def topology_to_schema(graph: nx.Graph) -> Topology:
    """Convert NetworkX graph to Pydantic Topology schema."""
    devices = []
    for node_id, attrs in graph.nodes(data=True):
        devices.append(Device(
            id=attrs["id"],
            name=attrs["name"],
            type=attrs["type"],
            status=attrs.get("status", DeviceStatus.HEALTHY),
            x=attrs.get("x"),
            y=attrs.get("y"),
            metadata=attrs.get("metadata", {}),
        ))

    links = []
    for u, v, attrs in graph.edges(data=True):
        links.append(Link(
            id=attrs["id"],
            source_id=attrs["source_id"],
            target_id=attrs["target_id"],
            type=attrs["type"],
            status=attrs.get("status", "up"),
        ))

    return Topology(devices=devices, links=links)


def schema_to_topology(topology: Topology) -> nx.Graph:
    """Convert Pydantic Topology schema to NetworkX graph."""
    graph = nx.Graph()

    for device in topology.devices:
        graph.add_node(
            device.id,
            id=device.id,
            name=device.name,
            type=device.type,
            status=device.status,
            x=device.x,
            y=device.y,
            metadata=device.metadata,
        )

    for link in topology.links:
        graph.add_edge(
            link.source_id,
            link.target_id,
            id=link.id,
            source_id=link.source_id,
            target_id=link.target_id,
            type=link.type,
            status=link.status,
        )

    return graph
