// ABOUTME: Center panel React Flow graph showing network subgraph around the incident.
// ABOUTME: Highlights the selected root-cause candidate and alarming devices.

import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  ReactFlowProvider,
  type Node,
  type Edge,
  type NodeProps,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Topology, Device, DeviceType } from "../../types/topology";

const DEVICE_COLORS: Record<DeviceType, string> = {
  router: "#3B82F6",
  switch: "#10B981",
  olt: "#8B5CF6",
  server: "#F59E0B",
  power_feed: "#EF4444",
  duct: "#64748B",
};

const DEVICE_LABELS: Record<DeviceType, string> = {
  router: "R",
  switch: "S",
  olt: "O",
  server: "SV",
  power_feed: "PF",
  duct: "D",
};

function IncidentNode({ data }: NodeProps) {
  const device = data.device as Device;
  const isCandidate = data.isCandidate as boolean;
  const isAlarming = data.isAlarming as boolean;
  const color = DEVICE_COLORS[device.type] || "#64748B";
  const size = isCandidate ? 56 : 40;

  return (
    <>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <div style={{ position: "relative", width: size, height: size }}>
        {/* Candidate glow */}
        {isCandidate && (
          <div style={{
            position: "absolute",
            inset: -8,
            borderRadius: "50%",
            background: "rgba(59,130,246,0.15)",
            animation: "pulse 2s infinite",
          }} />
        )}

        {/* Alarming sonar ring */}
        {isAlarming && !isCandidate && (
          <div style={{
            position: "absolute",
            inset: -6,
            borderRadius: "50%",
            border: `2px solid ${color}`,
            opacity: 0.4,
            animation: "sonar 1.5s ease-out infinite",
          }} />
        )}

        {/* Node circle */}
        <div style={{
          width: size,
          height: size,
          borderRadius: "50%",
          border: `${isCandidate ? 3 : 2}px solid ${isCandidate ? "#3B82F6" : isAlarming ? "#EF4444" : color}`,
          background: isCandidate ? "#162040" : "#111827",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: isCandidate ? "0 0 20px rgba(59,130,246,0.4)" : "none",
          transition: "all 0.2s ease",
        }}>
          <span style={{
            fontSize: isCandidate ? 14 : 10,
            fontWeight: 600,
            color: isCandidate ? "#3B82F6" : isAlarming ? "#EF4444" : color,
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            {DEVICE_LABELS[device.type] || "?"}
          </span>
        </div>

        {/* Label */}
        <div style={{
          position: "absolute",
          top: size + 4,
          left: "50%",
          transform: "translateX(-50%)",
          fontSize: isCandidate ? 10 : 9,
          color: isCandidate ? "#F1F5F9" : "#94A3B8",
          whiteSpace: "nowrap",
          textAlign: "center",
          fontWeight: isCandidate ? 600 : 400,
        }}>
          {device.name}
        </div>

        {/* Candidate label */}
        {isCandidate && (
          <div style={{
            position: "absolute",
            bottom: size + 16,
            left: "50%",
            transform: "translateX(-50%)",
            fontSize: 8,
            fontWeight: 700,
            letterSpacing: "0.08em",
            color: "#3B82F6",
            whiteSpace: "nowrap",
            textTransform: "uppercase",
          }}>
            SUSPECTED ROOT CAUSE
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
    </>
  );
}

const nodeTypes = { incidentDevice: IncidentNode };

function Legend({ deviceCount, linkCount, alarmingCount }: { deviceCount: number; linkCount: number; alarmingCount: number }) {
  const items: Array<{ type: DeviceType; label: string }> = [
    { type: "router", label: "Router" },
    { type: "switch", label: "Switch" },
    { type: "olt", label: "OLT" },
    { type: "server", label: "Server" },
    { type: "power_feed", label: "Power" },
  ];
  return (
    <div style={{
      position: "absolute",
      top: 12,
      left: 12,
      display: "flex",
      gap: 12,
      background: "rgba(7, 9, 15, 0.85)",
      border: "1px solid #1E293B",
      borderRadius: 4,
      padding: "6px 12px",
      zIndex: 5,
    }}>
      {items.map(({ type, label }) => (
        <div key={type} style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <div style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            border: `2px solid ${DEVICE_COLORS[type]}`,
            background: "#111827",
          }} />
          <span style={{ fontSize: 10, color: "#94A3B8" }}>{label}</span>
        </div>
      ))}
    </div>
  );
}

interface Props {
  topology: Topology | null;
  selectedCandidateId: string | null;
  alarmingDeviceIds: Set<string>;
}

export default function TopologySubgraph({ topology, selectedCandidateId, alarmingDeviceIds }: Props) {
  const { nodes, edges, stats } = useMemo(() => {
    if (!topology) return { nodes: [], edges: [], stats: { devices: 0, links: 0, alarming: 0 } };

    const rfNodes: Node[] = topology.devices.map((d) => ({
      id: d.id,
      type: "incidentDevice",
      position: { x: d.x ?? Math.random() * 800, y: d.y ?? Math.random() * 600 },
      data: {
        device: d,
        isCandidate: d.id === selectedCandidateId,
        isAlarming: alarmingDeviceIds.has(d.id),
      },
    }));

    const rfEdges: Edge[] = topology.links.map((l) => ({
      id: l.id,
      source: l.source_id,
      target: l.target_id,
      style: {
        stroke: l.type === "power" ? "#F59E0B" : l.type === "logical" ? "#8B5CF6" : "#1E293B",
        strokeWidth: 1,
        strokeDasharray: l.type === "power" ? "4 4" : l.type === "logical" ? "6 3" : undefined,
      },
      animated: false,
    }));

    return {
      nodes: rfNodes,
      edges: rfEdges,
      stats: {
        devices: topology.devices.length,
        links: topology.links.length,
        alarming: topology.devices.filter((d) => alarmingDeviceIds.has(d.id)).length,
      },
    };
  }, [topology, selectedCandidateId, alarmingDeviceIds]);

  if (!topology) {
    return (
      <div
        data-testid="topology-subgraph"
        style={{
          flex: 1,
          background: "var(--bg-base)",
          border: "1px solid var(--border-default)",
          borderRadius: 4,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-muted)",
          fontSize: 13,
        }}
      >
        Loading topology...
      </div>
    );
  }

  return (
    <div
      data-testid="topology-subgraph"
      style={{
        flex: 1,
        background: "var(--bg-base)",
        border: "1px solid var(--border-default)",
        borderRadius: 8,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div style={{
        position: "absolute",
        top: 12,
        right: 12,
        zIndex: 5,
        fontSize: 10,
        color: "var(--text-muted)",
        fontFamily: "'JetBrains Mono', monospace",
      }}>
        {stats.devices} devices · {stats.links} links · {stats.alarming} alarming
      </div>

      <Legend deviceCount={stats.devices} linkCount={stats.links} alarmingCount={stats.alarming} />

      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.2}
          maxZoom={3}
          proOptions={{ hideAttribution: true }}
          defaultEdgeOptions={{ type: "default" }}
        >
          <Background color="#1E293B" gap={24} size={1} />
          <Controls
            showInteractive={false}
            style={{ background: "#111827", border: "1px solid #1E293B", borderRadius: 4 }}
          />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
