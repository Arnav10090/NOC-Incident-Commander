# ABOUTME: Pydantic schemas for network topology devices and links.
# ABOUTME: Matches the shared contract in CONTEXT.md exactly.

from pydantic import BaseModel

from app.schemas import DeviceStatus, DeviceType, LinkType


class Device(BaseModel):
    id: str
    name: str
    type: DeviceType
    status: DeviceStatus = DeviceStatus.HEALTHY
    x: float | None = None
    y: float | None = None
    metadata: dict = {}


class Link(BaseModel):
    id: str
    source_id: str
    target_id: str
    type: LinkType
    status: str = "up"


class Topology(BaseModel):
    devices: list[Device]
    links: list[Link]
