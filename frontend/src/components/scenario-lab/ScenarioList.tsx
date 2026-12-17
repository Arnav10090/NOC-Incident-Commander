// ABOUTME: Left panel listing 30 scenarios grouped by category with status indicators.
// ABOUTME: Supports filtering by category and run status (passed/failed/not-run).

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Check, X, Minus, Circle } from "lucide-react";
import type { Scenario, ScenarioResult } from "../../types/scenario";

const CATEGORY_LABELS: Record<string, string> = {
  single_fault: "Single Fault",
  multi_fault: "Multi-Fault",
  silent_failure: "Silent Failure",
  maintenance_decoy: "Maintenance Decoy",
  backup_path: "Backup Path",
  shared_risk: "Shared Risk",
  cascading: "Cascading",
  ambiguous: "Ambiguous",
};

const CATEGORY_COLORS: Record<string, string> = {
  single_fault: "var(--chart-1)",
  multi_fault: "var(--chart-2)",
  silent_failure: "var(--chart-5)",
  maintenance_decoy: "var(--chart-3)",
  backup_path: "var(--chart-6)",
  shared_risk: "var(--chart-4)",
  cascading: "var(--warning)",
  ambiguous: "var(--text-muted)",
};

type StatusFilter = "all" | "passed" | "partial" | "failed" | "not_run";

function getScenarioStatus(
  scenarioId: string,
  results: Map<string, ScenarioResult>
): "passed" | "partial" | "failed" | "not_run" {
  const result = results.get(scenarioId);
  if (!result) return "not_run";
  if (result.top1_match) return "passed";
  if (result.top3_match) return "partial";
  return "failed";
}

function StatusIcon({ status }: { status: ReturnType<typeof getScenarioStatus> }) {
  switch (status) {
    case "passed":
      return (
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "var(--success)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Check size={11} style={{ color: "var(--text-inverse)" }} strokeWidth={3} />
        </div>
      );
    case "partial":
      return (
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "var(--warning)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Minus size={11} style={{ color: "var(--text-inverse)" }} strokeWidth={3} />
        </div>
      );
    case "failed":
      return (
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "var(--critical)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <X size={11} style={{ color: "var(--text-inverse)" }} strokeWidth={3} />
        </div>
      );
    default:
      return (
        <Circle
          size={18}
          style={{ color: "var(--text-muted)", flexShrink: 0 }}
          strokeWidth={1.5}
        />
      );
  }
}

interface Props {
  scenarios: Scenario[];
  results: Map<string, ScenarioResult>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
}

export default function ScenarioList({
  scenarios,
  results,
  selectedId,
  onSelect,
  loading,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const groups: Record<string, Scenario[]> = {};
    for (const s of scenarios) {
      const status = getScenarioStatus(s.id, results);
      if (statusFilter !== "all" && status !== statusFilter) continue;
      if (categoryFilter && s.category !== categoryFilter) continue;
      if (!groups[s.category]) groups[s.category] = [];
      groups[s.category].push(s);
    }
    return groups;
  }, [scenarios, results, statusFilter, categoryFilter]);

  const categories = useMemo(
    () => [...new Set(scenarios.map((s) => s.category))],
    [scenarios]
  );

  const FILTER_PILLS: { label: string; value: StatusFilter }[] = [
    { label: "All", value: "all" },
    { label: "Passed", value: "passed" },
    { label: "Partial", value: "partial" },
    { label: "Failed", value: "failed" },
    { label: "Not Run", value: "not_run" },
  ];

  if (loading) {
    return (
      <div
        style={{
          width: 340,
          minWidth: 340,
          background: "var(--bg-surface)",
          borderRight: "1px solid var(--border-default)",
          borderRadius: 4,
          padding: 16,
        }}
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            style={{
              height: 44,
              background: "var(--bg-overlay)",
              borderRadius: 4,
              marginBottom: 8,
              animation: "pulse 1.5s ease-in-out infinite",
              animationDelay: `${i * 0.1}s`,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        width: 340,
        minWidth: 340,
        background: "var(--bg-surface)",
        borderRight: "1px solid var(--border-default)",
        borderRadius: 4,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Filter bar */}
      <div
        style={{
          padding: "12px 12px 8px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {FILTER_PILLS.map(({ label, value }) => (
            <button
              key={value}
              onClick={() => setStatusFilter(value)}
              style={{
                padding: "2px 10px",
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 500,
                border: "1px solid",
                borderColor:
                  statusFilter === value
                    ? "var(--info)"
                    : "var(--border-default)",
                background:
                  statusFilter === value
                    ? "var(--info-muted)"
                    : "transparent",
                color:
                  statusFilter === value
                    ? "var(--info)"
                    : "var(--text-secondary)",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          <button
            onClick={() => setCategoryFilter(null)}
            style={{
              padding: "2px 8px",
              borderRadius: 999,
              fontSize: 10,
              border: "1px solid",
              borderColor:
                categoryFilter === null
                  ? "var(--info)"
                  : "var(--border-default)",
              background:
                categoryFilter === null ? "var(--info-muted)" : "transparent",
              color:
                categoryFilter === null
                  ? "var(--info)"
                  : "var(--text-muted)",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() =>
                setCategoryFilter(categoryFilter === cat ? null : cat)
              }
              style={{
                padding: "2px 8px",
                borderRadius: 999,
                fontSize: 10,
                border: "1px solid",
                borderColor:
                  categoryFilter === cat
                    ? CATEGORY_COLORS[cat] || "var(--info)"
                    : "var(--border-default)",
                background:
                  categoryFilter === cat ? "var(--bg-overlay)" : "transparent",
                color:
                  categoryFilter === cat
                    ? CATEGORY_COLORS[cat] || "var(--info)"
                    : "var(--text-muted)",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {CATEGORY_LABELS[cat] || cat}
            </button>
          ))}
        </div>
      </div>

      {/* Scenario list */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
        {Object.entries(grouped).map(([category, items]) => (
          <div key={category}>
            <div
              style={{
                position: "sticky",
                top: 0,
                padding: "8px 16px 4px",
                fontSize: 11,
                fontWeight: 500,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--text-muted)",
                background: "var(--bg-surface)",
                zIndex: 1,
              }}
            >
              {CATEGORY_LABELS[category] || category}
            </div>
            {items.map((scenario, i) => {
              const status = getScenarioStatus(scenario.id, results);
              const result = results.get(scenario.id);
              const isSelected = selectedId === scenario.id;
              return (
                <motion.button
                  key={scenario.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.2 }}
                  onClick={() => onSelect(scenario.id)}
                  style={{
                    width: "100%",
                    padding: "8px 12px 8px 16px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    cursor: "pointer",
                    border: "none",
                    borderLeft: isSelected
                      ? "2px solid var(--info)"
                      : "2px solid transparent",
                    background: isSelected
                      ? "var(--info-muted)"
                      : "transparent",
                    textAlign: "left",
                    transition: "all 0.15s ease",
                  }}
                >
                  <StatusIcon status={status} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        color: "var(--text-primary)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {scenario.name}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 2,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 10,
                          color:
                            CATEGORY_COLORS[scenario.category] ||
                            "var(--text-muted)",
                          padding: "0 6px",
                          borderRadius: 999,
                          border: `1px solid ${CATEGORY_COLORS[scenario.category] || "var(--border-default)"}`,
                          lineHeight: "16px",
                        }}
                      >
                        {CATEGORY_LABELS[scenario.category] ||
                          scenario.category}
                      </span>
                      {result && (
                        <span
                          style={{
                            fontSize: 11,
                            color: "var(--text-muted)",
                            fontFamily: "'JetBrains Mono', monospace",
                          }}
                        >
                          {(result.time_ms / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        ))}
        {Object.keys(grouped).length === 0 && (
          <div
            style={{
              padding: 24,
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: 13,
            }}
          >
            No scenarios match filters
          </div>
        )}
      </div>
    </div>
  );
}
