# ABOUTME: REST endpoints for network topology CRUD and generation.
# ABOUTME: Serves full topology, individual devices, subgraphs, and synthetic generation.

import networkx as nx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.topology import DeviceModel, LinkModel
from app.schemas.topology import Device, Topology
from app.services.topology_generator import (
    generate_topology,
    schema_to_topology,
    topology_to_schema,
)

router = APIRouter()

# In-memory NetworkX graph for fast access by other services
_current_graph: nx.Graph | None = None


def get_current_graph() -> nx.Graph | None:
    return _current_graph


@router.get("/", response_model=Topology)
async def get_topology(db: AsyncSession = Depends(get_db)):
    """Return the full network topology from the database."""
    devices_result = await db.execute(select(DeviceModel))
    devices = devices_result.scalars().all()

    links_result = await db.execute(select(LinkModel))
    links = links_result.scalars().all()

    return Topology(
        devices=[
            Device(
                id=d.id, name=d.name, type=d.type, status=d.status,
                x=d.x, y=d.y, metadata=d.metadata_ or {},
            )
            for d in devices
        ],
        links=[
            {"id": lk.id, "source_id": lk.source_id, "target_id": lk.target_id,
             "type": lk.type, "status": lk.status}
            for lk in links
        ],
    )


@router.get("/devices/{device_id}", response_model=Device)
async def get_device(device_id: str, db: AsyncSession = Depends(get_db)):
    """Return a single device. 404 if not found."""
    result = await db.execute(
        select(DeviceModel).where(DeviceModel.id == device_id)
    )
    device = result.scalar_one_or_none()
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found")
    return Device(
        id=device.id, name=device.name, type=device.type, status=device.status,
        x=device.x, y=device.y, metadata=device.metadata_ or {},
    )


@router.get("/subgraph", response_model=Topology)
async def get_subgraph(
    center: str,
    hops: int = 2,
    db: AsyncSession = Depends(get_db),
):
    """Return the subgraph within N hops of the center device."""
    global _current_graph

    # Check center device exists
    result = await db.execute(
        select(DeviceModel).where(DeviceModel.id == center)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Center device not found")

    # Build graph from DB if not in memory
    if _current_graph is None or center not in _current_graph:
        topo = await get_topology(db)
        _current_graph = schema_to_topology(topo)

    if center not in _current_graph:
        raise HTTPException(status_code=404, detail="Center device not found in graph")

    neighborhood = nx.ego_graph(_current_graph, center, radius=hops)
    return topology_to_schema(neighborhood)


@router.post("/generate", response_model=Topology)
async def generate_new_topology(db: AsyncSession = Depends(get_db)):
    """Generate a new synthetic topology and persist it."""
    global _current_graph

    # Clear existing topology
    await db.execute(LinkModel.__table__.delete())
    await db.execute(DeviceModel.__table__.delete())

    graph = generate_topology()
    _current_graph = graph
    schema = topology_to_schema(graph)

    # Persist devices
    for device in schema.devices:
        db.add(DeviceModel(
            id=device.id, name=device.name, type=device.type.value,
            status=device.status.value, x=device.x, y=device.y,
            metadata_=device.metadata,
        ))

    # Persist links
    for link in schema.links:
        db.add(LinkModel(
            id=link.id, source_id=link.source_id, target_id=link.target_id,
            type=link.type.value, status=link.status,
        ))

    await db.commit()
    return schema
