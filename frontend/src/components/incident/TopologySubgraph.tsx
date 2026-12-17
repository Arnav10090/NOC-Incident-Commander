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

function Legend() {
  const statusItems = [
    { color: "#3B82F6", label: "Selected candidate", filled: true },
    { color: "#EF4444", label: "Alarming device", filled: false },
    { color: "#64748B", label: "Healthy device", filled: false },
  ];
  const typeItems: Array<{ type: DeviceType; label: string }> = [
    { type: "router", label: "Router" },
    { type: "switch", label: "Switch" },
    { type: "olt", label: "OLT" },
    { type: "server", label: "Server" },
    { type: "power_feed", label: "Power feed" },
  ];
  return (
    <div style={{
      position: "absolute",
      bottom: 12,
      left: 16,
      right: 16,
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      zIndex: 5,
    }}>
      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        {statusItems.map(({ color, label, filled }) => (
          <div key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: filled ? color : "transparent",
              border: `2px solid ${color}`,
            }} />
            <span style={{ fontSize: 11, color: "#94A3B8" }}>{label}</span>
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 20, borderTop: "2px dashed #F59E0B" }} />
          <span style={{ fontSize: 11, color: "#94A3B8" }}>Power link</span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {typeItems.map(({ type, label }, i) => (
          <span key={type} style={{ fontSize: 11, color: "#64748B" }}>
            {label}{i < typeItems.length - 1 ? " ·" : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

interface Props {
  topology: Topology | null;
  selectedCandidateId: string | null;
  alarmingDeviceIds: Set<string>;
  alarmingCount?: number;
  healthyCount?: number;
  linkCount?: number;
}

export default function TopologySubgraph({ topology, selectedCandidateId, alarmingDeviceIds, alarmingCount, healthyCount, linkCount }: Props) {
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
        flex: "1 1 0%",
        minWidth: 0,
        height: "100%",
        background: "var(--bg-surface)",
        borderRadius: 8,
        border: "1px solid rgba(30,41,59,0.25)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div style={{
        position: "absolute",
        top: 12,
        left: 16,
        right: 16,
        zIndex: 5,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
      }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
            Incident topology
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>
            {stats.devices} devices · {linkCount ?? stats.links} connections · selected candidate highlighted
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {alarmingCount !== undefined && (
            <span style={{
              fontSize: 11, fontFamily: "'JetBrains Mono', monospace",
              color: "var(--critical)", background: "var(--critical-muted)",
              border: "1px solid rgba(239,68,68,0.2)", borderRadius: 6,
              padding: "3px 10px", fontWeight: 600,
            }}>
              {String(alarmingCount).padStart(2, "0")} alarming
            </span>
          )}
          {healthyCount !== undefined && (
            <span style={{
              fontSize: 11, fontFamily: "'JetBrains Mono', monospace",
              color: "var(--text-secondary)", background: "var(--bg-overlay)",
              border: "1px solid rgba(30,41,59,0.5)", borderRadius: 6,
              padding: "3px 10px", fontWeight: 600,
            }}>
              {healthyCount} healthy
            </span>
          )}
        </div>
      </div>

      <Legend />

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
