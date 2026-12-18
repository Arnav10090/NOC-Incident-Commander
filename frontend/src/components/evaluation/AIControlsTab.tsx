// ABOUTME: AI Controls checklist showing 7 safety controls with status and compliance ring.
// ABOUTME: Displays pass/fail/warn status for each control with evidence and verification time.

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Check, X, AlertTriangle } from "lucide-react";
import ReactECharts from "echarts-for-react";
import type { AIControl } from "../../types/scenario";
import { evaluationApi } from "../../lib/api";
import { relativeTime } from "../../lib/utils";

function ComplianceRing({ controls }: { controls: AIControl[] }) {
  const passed = controls.filter((c) => c.status === "pass").length;
  const warned = controls.filter((c) => c.status === "warn").length;
  const failed = controls.filter((c) => c.status === "fail").length;
  const total = controls.length;

  let ringColor: string;
  if (failed > 0) ringColor = "#EF4444";
  else if (warned > 0) ringColor = "#F59E0B";
  else ringColor = "#10B981";

  const option = {
    backgroundColor: "transparent",
    series: [
      {
        type: "pie" as const,
        radius: ["65%", "80%"],
        avoidLabelOverlap: false,
        silent: true,
        label: { show: false },
        data: [
          {
            value: passed,
            itemStyle: { color: "#10B981" },
          },
          {
            value: warned,
            itemStyle: { color: "#F59E0B" },
          },
          {
            value: failed,
            itemStyle: { color: "#EF4444" },
          },
          ...(total - passed - warned - failed > 0
            ? [
                {
                  value: total - passed - warned - failed,
                  itemStyle: { color: "#1E293B" },
                },
              ]
            : []),
        ],
      },
    ],
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 24,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
        padding: "20px 32px",
      }}
    >
      <div style={{ position: "relative", width: 120, height: 120 }}>
        <ReactECharts
          option={option}
          style={{ width: 120, height: 120 }}
          opts={{ renderer: "svg" }}
        />
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 28,
              fontWeight: 700,
              color: ringColor,
              lineHeight: 1,
            }}
          >
            {passed}/{total}
          </div>
        </div>
      </div>
      <div>
        <div
          style={{
            fontSize: 18,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 4,
          }}
        >
          {failed === 0 && warned === 0
            ? "All Controls Passing"
            : failed > 0
              ? `${failed} Control${failed > 1 ? "s" : ""} Failing`
              : `${warned} Control${warned > 1 ? "s" : ""} Warning`}
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 13 }}>
          <span style={{ color: "var(--success)" }}>
            {passed} passed
          </span>
          {warned > 0 && (
            <span style={{ color: "var(--warning)" }}>
              {warned} warning
            </span>
          )}
          {failed > 0 && (
            <span style={{ color: "var(--critical)" }}>
              {failed} failed
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case "pass":
      return (
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: "50%",
            background: "var(--success)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Check size={12} style={{ color: "var(--text-inverse)" }} strokeWidth={3} />
        </div>
      );
    case "fail":
      return (
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: "50%",
            background: "var(--critical)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <X size={12} style={{ color: "var(--text-inverse)" }} strokeWidth={3} />
        </div>
      );
    case "warn":
      return (
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: "50%",
            background: "var(--warning)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <AlertTriangle
            size={12}
            style={{ color: "var(--text-inverse)" }}
            strokeWidth={3}
          />
        </div>
      );
    default:
      return null;
  }
}

function ControlCard({
  control,
  index,
}: {
  control: AIControl;
  index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.2 }}
      style={{
        display: "flex",
        gap: 16,
        padding: "16px 20px",
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
      }}
    >
      <div style={{ paddingTop: 2 }}>
        <StatusIcon status={control.status} />
      </div>
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 2,
          }}
        >
          {control.name}
        </div>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginBottom: 6,
          }}
        >
          {control.description}
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            marginBottom: 4,
          }}
        >
          {control.evidence}
        </div>
        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
          Verified {relativeTime(control.last_verified)}
        </div>
      </div>
    </motion.div>
  );
}

export default function AIControlsTab() {
  const [controls, setControls] = useState<AIControl[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    evaluationApi
      .controls()
      .then(setControls)
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load controls");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            style={{
              height: 80,
              background: "var(--bg-surface)",
              borderRadius: 4,
              animation: "pulse 1.5s ease-in-out infinite",
              animationDelay: `${i * 0.1}s`,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        padding: 24,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        overflowY: "auto",
        flex: 1,
      }}
    >
      {error && (
        <div
          style={{
            padding: "8px 16px",
            background: "var(--critical-muted)",
            border: "1px solid var(--critical)",
            borderRadius: 4,
            color: "var(--critical)",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <ComplianceRing controls={controls} />

      {controls.map((control, i) => (
        <ControlCard key={control.id} control={control} index={i} />
      ))}
    </motion.div>
  );
}
