// ABOUTME: Interactive topology graph using React Flow with custom device nodes.
// ABOUTME: Includes expand modal, selected device highlight, and device type legend.

import { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Maximize2, X } from "lucide-react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  type NodeProps,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Topology } from "../../types/topology";
import type { Device, DeviceType } from "../../types/topology";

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

function DeviceNode({ data, selected }: NodeProps) {
  const device = data.device as Device;
  const color = DEVICE_COLORS[device.type] || "#64748B";
  const isAlarming = device.status === "alarming";
  const isSelected = selected || data.highlighted;

  return (
    <>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <div
        style={{
          position: "relative",
          width: 40,
          height: 40,
          borderRadius: "50%",
          border: `2px solid ${isSelected ? "#3B82F6" : color}`,
          background: isSelected ? "#162040" : "#111827",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: isSelected ? "0 0 12px rgba(59, 130, 246, 0.4)" : "none",
          transition: "all 0.2s ease",
        }}
      >
        {isAlarming && (
          <div
            style={{
              position: "absolute",
              inset: -6,
              borderRadius: "50%",
              border: `2px solid ${color}`,
              opacity: 0.4,
              animation: "sonar 1.5s ease-out infinite",
            }}
          />
        )}
        <span
          style={{
            fontSize: 10,
            fontWeight: 600,
            color: isSelected ? "#3B82F6" : color,
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {DEVICE_LABELS[device.type] || "?"}
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          top: 44,
          left: "50%",
          transform: "translateX(-50%)",
          fontSize: 9,
          color: isSelected ? "#F1F5F9" : "#94A3B8",
          whiteSpace: "nowrap",
          textAlign: "center",
          fontWeight: isSelected ? 600 : 400,
        }}
      >
        {device.name}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ opacity: 0 }}
      />
    </>
  );
}

const nodeTypes = { device: DeviceNode };

function Legend() {
  const items: Array<{ type: DeviceType; label: string }> = [
    { type: "router", label: "Router" },
    { type: "switch", label: "Switch" },
    { type: "olt", label: "OLT" },
    { type: "server", label: "Server" },
    { type: "power_feed", label: "Power" },
  ];
  return (
    <div
      style={{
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
      }}
    >
      {items.map(({ type, label }) => (
        <div
          key={type}
          style={{ display: "flex", alignItems: "center", gap: 5 }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              border: `2px solid ${DEVICE_COLORS[type]}`,
              background: "#111827",
            }}
          />
          <span style={{ fontSize: 10, color: "#94A3B8" }}>{label}</span>
        </div>
      ))}
    </div>
  );
}

function PanToDevice({ deviceId }: { deviceId: string | null }) {
  const { setCenter, getNodes } = useReactFlow();
  useEffect(() => {
    if (!deviceId) return;
    const node = getNodes().find((n) => n.id === deviceId);
    if (node) {
      setCenter(node.position.x + 20, node.position.y + 20, {
        zoom: 1.5,
        duration: 600,
      });
    }
  }, [deviceId, setCenter, getNodes]);
  return null;
}

function TopologyCanvas({
  nodes,
  edges,
  expanded,
  selectedDevice,
}: {
  nodes: Node[];
  edges: Edge[];
  expanded: boolean;
  selectedDevice: string | null;
}) {
  return (
    <ReactFlowProvider>
      <ReactFlow
        key={expanded ? "expanded" : "inline"}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: expanded ? 0.2 : 0.15 }}
        minZoom={0.1}
        maxZoom={3}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ type: "default" }}
      >
        <Background color="#1E293B" gap={24} size={1} />
        <Controls
          showInteractive={false}
          style={{
            background: "#1C2333",
            border: "1px solid #1E293B",
            borderRadius: 4,
          }}
        />
        <MiniMap
          nodeColor={() => "#64748B"}
          maskColor="rgba(7, 9, 15, 0.7)"
          style={{
            background: "#0B0F1A",
            border: "1px solid #1E293B",
            borderRadius: 4,
            height: expanded ? 120 : 80,
            width: expanded ? 180 : 120,
          }}
        />
        <PanToDevice deviceId={selectedDevice} />
      </ReactFlow>
    </ReactFlowProvider>
  );
}

interface Props {
  topology: Topology | null;
  loading: boolean;
  selectedDevice?: string | null;
}

export default function TopologyGraph({
  topology,
  loading,
  selectedDevice = null,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  const { nodes, edges } = useMemo(() => {
    if (!topology || topology.devices.length === 0) {
      return { nodes: [] as Node[], edges: [] as Edge[] };
    }

    const rfNodes: Node[] = topology.devices.map((d) => ({
      id: d.id,
      type: "device",
      position: { x: d.x ?? 0, y: d.y ?? 0 },
      data: { device: d, highlighted: d.id === selectedDevice },
    }));

    const rfEdges: Edge[] = topology.links.map((l) => ({
      id: l.id,
      source: l.source_id,
      target: l.target_id,
      style: {
        stroke:
          l.type === "physical"
            ? "#475569"
            : l.type === "power"
              ? "#EF4444"
              : "#334155",
        strokeWidth: l.type === "physical" ? 1.5 : 1,
        strokeDasharray:
          l.type === "logical"
            ? "5 5"
            : l.type === "shared_risk"
              ? "2 4"
              : undefined,
      },
      animated: l.type === "physical",
    }));

    return { nodes: rfNodes, edges: rfEdges };
  }, [topology, selectedDevice]);

  if (loading) {
    return (
      <div
        style={{
          flex: 1,
          background: "#111827",
          border: "1px solid #1E293B",
          borderRadius: 4,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#64748B",
        }}
      >
        Loading topology...
      </div>
    );
  }

  return (
    <>
      {/* Inline graph */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          background: "#111827",
          border: "1px solid #1E293B",
          borderRadius: 4,
          position: "relative",
        }}
      >
        <button
          onClick={() => setExpanded(true)}
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            zIndex: 10,
            width: 32,
            height: 32,
            borderRadius: 4,
            border: "1px solid #334155",
            background: "#1C2333",
            color: "#94A3B8",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "#334155";
            e.currentTarget.style.color = "#F1F5F9";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "#1C2333";
            e.currentTarget.style.color = "#94A3B8";
          }}
          title="Expand topology"
        >
          <Maximize2 size={14} />
        </button>

        <div style={{ position: "absolute", inset: 0 }}>
          {!expanded && (
            <TopologyCanvas
              nodes={nodes}
              edges={edges}
              expanded={false}
              selectedDevice={selectedDevice}
            />
          )}
        </div>
      </div>

      {/* Fullscreen modal */}
      {createPortal(
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 1000,
                background: "rgba(7, 9, 15, 0.9)",
                display: "flex",
                flexDirection: "column",
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setExpanded(false);
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 20px",
                  borderBottom: "1px solid #1E293B",
                  background: "#0B0F1A",
                }}
              >
                <span
                  style={{ fontSize: 14, fontWeight: 600, color: "#F1F5F9" }}
                >
                  Network Topology
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 12,
                      color: "#64748B",
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                  >
                    {nodes.length} devices &middot; {edges.length} links
                  </span>
                  <button
                    onClick={() => setExpanded(false)}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 4,
                      border: "1px solid #334155",
                      background: "#1C2333",
                      color: "#94A3B8",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "#334155";
                      e.currentTarget.style.color = "#F1F5F9";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "#1C2333";
                      e.currentTarget.style.color = "#94A3B8";
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                transition={{ duration: 0.2, delay: 0.05 }}
                style={{
                  flex: 1,
                  margin: 12,
                  background: "#111827",
                  border: "1px solid #1E293B",
                  borderRadius: 8,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <Legend />
                <TopologyCanvas
                  nodes={nodes}
                  edges={edges}
                  expanded={true}
                  selectedDevice={selectedDevice}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
