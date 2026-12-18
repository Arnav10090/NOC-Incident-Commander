// ABOUTME: Center panel React Flow graph with deterministic layered layout.
// ABOUTME: Rows: routers, power feeds, switches, OLTs, servers. Straight edges, selected-node highlight.

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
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

const LAYER_ORDER: DeviceType[] = ["router", "power_feed", "switch", "olt", "server"];
const ROW_SPACING = 120;
const CANVAS_WIDTH = 1200;
const LEFT_MARGIN = 60;

function layerIndex(type: DeviceType): number {
  const idx = LAYER_ORDER.indexOf(type);
  return idx >= 0 ? idx : LAYER_ORDER.length;
}

function computeLayeredPositions(devices: Device[]): Map<string, { x: number; y: number }> {
  const rows = new Map<number, Device[]>();
  for (const d of devices) {
    const row = layerIndex(d.type);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row)!.push(d);
  }

  for (const [, group] of rows) {
    group.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const [row, group] of rows) {
    const count = group.length;
    const usableWidth = CANVAS_WIDTH - LEFT_MARGIN * 2;
    const spacing = count > 1 ? usableWidth / (count - 1) : 0;
    const startX = count > 1 ? LEFT_MARGIN : CANVAS_WIDTH / 2;
    for (let i = 0; i < count; i++) {
      positions.set(group[i].id, {
        x: startX + i * spacing,
        y: row * ROW_SPACING + 40,
      });
    }
  }
  return positions;
}

function IncidentNode({ data }: NodeProps) {
  const device = data.device as Device;
  const isCandidate = data.isCandidate as boolean;
  const isAlarming = data.isAlarming as boolean;
  const color = DEVICE_COLORS[device.type] || "#64748B";
  const size = isCandidate ? 52 : 38;

  return (
    <>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <div style={{ position: "relative", width: size, height: size }}>
        {isCandidate && (
          <div style={{
            position: "absolute",
            inset: -8,
            borderRadius: "50%",
            background: "rgba(59,130,246,0.15)",
            animation: "pulse 2s infinite",
          }} />
        )}

        {isAlarming && !isCandidate && (
          <div style={{
            position: "absolute",
            inset: -5,
            borderRadius: "50%",
            border: `2px solid ${color}`,
            opacity: 0.4,
            animation: "sonar 1.5s ease-out infinite",
          }} />
        )}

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
            fontSize: isCandidate ? 13 : 11,
            fontWeight: 600,
            color: isCandidate ? "#3B82F6" : isAlarming ? "#EF4444" : color,
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            {DEVICE_LABELS[device.type] || "?"}
          </span>
        </div>

        <div style={{
          position: "absolute",
          top: size + 3,
          left: "50%",
          transform: "translateX(-50%)",
          fontSize: 11,
          color: isCandidate ? "#F1F5F9" : "#94A3B8",
          whiteSpace: "nowrap",
          textAlign: "center",
          fontWeight: isCandidate ? 700 : 400,
        }}>
          {device.name}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
    </>
  );
}

const nodeTypes = { incidentDevice: IncidentNode };

interface Props {
  topology: Topology | null;
  selectedCandidateId: string | null;
  alarmingDeviceIds: Set<string>;
  alarmingCount?: number;
  healthyCount?: number;
  linkCount?: number;
}

export default function TopologySubgraph({ topology, selectedCandidateId, alarmingDeviceIds, alarmingCount, healthyCount, linkCount }: Props) {
  const [expanded, setExpanded] = useState(false);

  const { nodes, edges, stats, layoutKey } = useMemo(() => {
    if (!topology) return { nodes: [], edges: [], stats: { devices: 0, links: 0, alarming: 0 }, layoutKey: "empty" };

    const positions = computeLayeredPositions(topology.devices);

    const rfNodes: Node[] = topology.devices.map((d) => {
      const pos = positions.get(d.id) ?? { x: 0, y: 0 };
      return {
        id: d.id,
        type: "incidentDevice",
        position: pos,
        data: {
          device: d,
          isCandidate: d.id === selectedCandidateId,
          isAlarming: alarmingDeviceIds.has(d.id),
        },
      };
    });

    const selectedEdgeIds = new Set<string>();
    if (selectedCandidateId) {
      for (const l of topology.links) {
        if (l.source_id === selectedCandidateId || l.target_id === selectedCandidateId) {
          selectedEdgeIds.add(l.id);
        }
      }
    }

    const rfEdges: Edge[] = topology.links.map((l) => {
      const isHighlighted = selectedEdgeIds.has(l.id);
      const isPower = l.type === "power";
      return {
        id: l.id,
        source: l.source_id,
        target: l.target_id,
        type: "straight",
        style: {
          stroke: isHighlighted
            ? (isPower ? "#F59E0B" : "#3B82F6")
            : isPower
              ? "rgba(245,158,11,0.12)"
              : "rgba(100,116,139,0.12)",
          strokeWidth: isHighlighted ? 2 : 1,
          strokeDasharray: isPower ? "4 4" : undefined,
        },
        animated: false,
      };
    });

    const key = topology.devices.map((d) => d.id).sort().join(",") + "|" + (selectedCandidateId ?? "");

    return {
      nodes: rfNodes,
      edges: rfEdges,
      stats: {
        devices: topology.devices.length,
        links: topology.links.length,
        alarming: topology.devices.filter((d) => alarmingDeviceIds.has(d.id)).length,
      },
      layoutKey: key,
    };
  }, [topology, selectedCandidateId, alarmingDeviceIds]);

  if (!topology) {
    return (
      <div
        data-testid="topology-subgraph"
        style={{
          display: "flex", flexDirection: "column", height: "100%",
          background: "var(--bg-surface)", border: "1px solid rgba(30,41,59,0.25)",
          borderRadius: 12, alignItems: "center", justifyContent: "center",
          color: "var(--text-muted)", fontSize: 13,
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
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minWidth: 0,
        background: "var(--bg-surface)",
        borderRadius: 12,
        border: "1px solid rgba(30,41,59,0.25)",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div style={{
        flex: "none",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "8px 12px",
        borderBottom: "1px solid rgba(30,41,59,0.15)",
      }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.2 }}>
            Incident topology · {selectedCandidateId || ""}
          </div>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1, fontFamily: "'JetBrains Mono', monospace" }}>
            {stats.devices} devices · {linkCount ?? stats.links} connections · selected candidate highlighted
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexShrink: 0, alignItems: "center" }}>
          {alarmingCount !== undefined && (
            <span style={{
              fontSize: 10, fontFamily: "'JetBrains Mono', monospace",
              color: "var(--critical)", background: "var(--critical-muted)",
              border: "1px solid rgba(239,68,68,0.2)", borderRadius: 6,
              padding: "2px 8px", fontWeight: 600,
            }}>
              {String(alarmingCount).padStart(2, "0")} alarming
            </span>
          )}
          {healthyCount !== undefined && (
            <span style={{
              fontSize: 10, fontFamily: "'JetBrains Mono', monospace",
              color: "var(--text-secondary)", background: "var(--bg-overlay)",
              border: "1px solid rgba(30,41,59,0.5)", borderRadius: 6,
              padding: "2px 8px", fontWeight: 600,
            }}>
              {healthyCount} healthy
            </span>
          )}
          <button
            onClick={() => setExpanded(true)}
            title="Expand topology"
            style={{
              width: 28, height: 28, borderRadius: 6,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: "var(--bg-overlay)", border: "1px solid rgba(30,41,59,0.4)",
              color: "var(--text-muted)", cursor: "pointer",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "#334155"; e.currentTarget.style.color = "#F1F5F9"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-overlay)"; e.currentTarget.style.color = "var(--text-muted)"; }}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div style={{ flex: "1 1 0%", minHeight: 0, position: "relative" }}>
        <ReactFlowProvider>
          <ReactFlow
            key={layoutKey}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.15 }}
            minZoom={0.2}
            maxZoom={3}
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{ type: "straight" }}
          >
            <Background color="#1E293B" gap={24} size={1} />
          </ReactFlow>
        </ReactFlowProvider>
      </div>

      {/* Legend — outside the canvas */}
      <div style={{
        flex: "none",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "4px 12px",
        borderTop: "1px solid rgba(30,41,59,0.15)",
        background: "var(--bg-surface)",
        height: 28,
      }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {[
            { color: "#3B82F6", label: "Selected", filled: true },
            { color: "#EF4444", label: "Alarming", filled: false },
            { color: "#64748B", label: "Healthy", filled: false },
          ].map(({ color, label, filled }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <div style={{
                width: 7, height: 7, borderRadius: "50%",
                background: filled ? color : "transparent",
                border: `2px solid ${color}`,
              }} />
              <span style={{ fontSize: 10, color: "#94A3B8" }}>{label}</span>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div style={{ width: 14, borderTop: "2px dashed #F59E0B" }} />
            <span style={{ fontSize: 10, color: "#94A3B8" }}>Power link</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {["R Router", "S Switch", "O OLT", "PF Power feed"].map((item, i, arr) => (
            <span key={item} style={{ fontSize: 10, color: "#64748B" }}>
              {item}{i < arr.length - 1 ? " ·" : ""}
            </span>
          ))}
        </div>
      </div>

      {/* Fullscreen expand modal */}
      {expanded && createPortal(
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(0,0,0,0.85)", backdropFilter: "blur(4px)",
            display: "flex", flexDirection: "column",
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setExpanded(false); }}
        >
          <div style={{
            flex: "none", display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "12px 20px", borderBottom: "1px solid rgba(30,41,59,0.3)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>Network Topology</span>
              {alarmingCount !== undefined && (
                <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "var(--critical)", background: "var(--critical-muted)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 6, padding: "2px 10px", fontWeight: 600 }}>
                  {String(alarmingCount).padStart(2, "0")} alarming
                </span>
              )}
              {healthyCount !== undefined && (
                <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "var(--text-secondary)", background: "var(--bg-overlay)", border: "1px solid rgba(30,41,59,0.5)", borderRadius: 6, padding: "2px 10px", fontWeight: 600 }}>
                  {healthyCount} healthy
                </span>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: "var(--text-muted)" }}>
                {stats.devices} devices · {linkCount ?? stats.links} links
              </span>
              <button
                onClick={() => setExpanded(false)}
                style={{
                  width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
                  background: "var(--bg-overlay)", border: "1px solid rgba(30,41,59,0.4)", color: "var(--text-muted)", cursor: "pointer",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = "#F1F5F9"; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <ReactFlowProvider>
              <ReactFlow
                key={layoutKey + "-expanded"}
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                minZoom={0.1}
                maxZoom={3}
                proOptions={{ hideAttribution: true }}
                defaultEdgeOptions={{ type: "straight" }}
              >
                <Background color="#1E293B" gap={24} size={1} />
              </ReactFlow>
            </ReactFlowProvider>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
