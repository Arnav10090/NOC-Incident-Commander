// ABOUTME: TypeScript interfaces for topology devices and links.
// ABOUTME: Matches backend Pydantic schemas in schemas/topology.py.

export type DeviceType =
  | "router"
  | "switch"
  | "olt"
  | "server"
  | "power_feed"
  | "duct";

export type DeviceStatus = "healthy" | "alarming" | "silent" | "maintenance";

export type LinkType = "physical" | "logical" | "power" | "shared_risk";

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  status: DeviceStatus;
  x?: number;
  y?: number;
  metadata?: Record<string, unknown>;
}

export interface Link {
  id: string;
  source_id: string;
  target_id: string;
  type: LinkType;
  status: string;
}

export interface Topology {
  devices: Device[];
  links: Link[];
}
