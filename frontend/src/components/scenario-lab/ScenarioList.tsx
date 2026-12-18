// ABOUTME: Left panel listing 30 scenarios with search, category dropdown, status filter tabs.
// ABOUTME: Expandable accordion groups by category with status dots and scenario IDs.

import { useState, useMemo } from "react";
import { Check, X, Minus, Circle, ChevronDown, ChevronRight, Search } from "lucide-react";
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

const CATEGORY_ABBREV: Record<string, string> = {
  single_fault: "SF",
  multi_fault: "MF",
  silent_failure: "SiF",
  maintenance_decoy: "MD",
  backup_path: "BP",
  shared_risk: "SR",
  cascading: "CS",
  ambiguous: "AM",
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
  const size = 16;
  const iconSize = 10;
  switch (status) {
    case "passed":
      return (
        <div style={{ width: size, height: size, borderRadius: "50%", background: "var(--success)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Check size={iconSize} style={{ color: "#fff" }} strokeWidth={3} />
        </div>
      );
    case "partial":
      return (
        <div style={{ width: size, height: size, borderRadius: "50%", background: "var(--warning)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Minus size={iconSize} style={{ color: "#fff" }} strokeWidth={3} />
        </div>
      );
    case "failed":
      return (
        <div style={{ width: size, height: size, borderRadius: "50%", background: "var(--critical)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <X size={iconSize} style={{ color: "#fff" }} strokeWidth={3} />
        </div>
      );
    default:
      return <Circle size={size} style={{ color: "var(--text-muted)", flexShrink: 0 }} strokeWidth={1.5} />;
  }
}

interface Props {
  scenarios: Scenario[];
  results: Map<string, ScenarioResult>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
}

export default function ScenarioList({ scenarios, results, selectedId, onSelect, loading }: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const categories = useMemo(() => [...new Set(scenarios.map((s) => s.category))].sort(), [scenarios]);

  const filtered = useMemo(() => {
    return scenarios.filter((s) => {
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      const status = getScenarioStatus(s.id, results);
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!s.name.toLowerCase().includes(q) && !s.id.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [scenarios, results, categoryFilter, statusFilter, searchQuery]);

  const grouped = useMemo(() => {
    const groups: Record<string, Scenario[]> = {};
    for (const s of filtered) {
      if (!groups[s.category]) groups[s.category] = [];
      groups[s.category].push(s);
    }
    return groups;
  }, [filtered]);

  function toggleCategory(cat: string) {
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
  }

  function categoryCount(cat: string): { passed: number; total: number } {
    const items = scenarios.filter((s) => s.category === cat);
    const passed = items.filter((s) => {
      const st = getScenarioStatus(s.id, results);
      return st === "passed";
    }).length;
    return { passed, total: items.length };
  }

  const FILTER_TABS: { label: string; value: StatusFilter }[] = [
    { label: "All", value: "all" },
    { label: "Passed", value: "passed" },
    { label: "Partial", value: "partial" },
    { label: "Failed", value: "failed" },
    { label: "Not run", value: "not_run" },
  ];

  if (loading) {
    return (
      <div style={{ width: 360, minWidth: 360, background: "var(--bg-surface)", borderRight: "1px solid var(--border-default)", padding: 16 }}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ height: 40, background: "var(--bg-overlay)", borderRadius: 6, marginBottom: 6, animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i * 0.1}s` }} />
        ))}
      </div>
    );
  }

  return (
    <div style={{ width: 360, minWidth: 360, background: "var(--bg-surface)", borderRight: "1px solid var(--border-default)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Search + category dropdown */}
      <div style={{ padding: "10px 12px 6px", display: "flex", gap: 8, flexShrink: 0 }}>
        <div style={{ flex: 1, position: "relative" }}>
          <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input
            type="text"
            placeholder="Search scenarios"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: "100%",
              padding: "7px 10px 7px 30px",
              borderRadius: 8,
              border: "1px solid var(--border-default)",
              background: "var(--bg-overlay)",
              color: "var(--text-primary)",
              fontSize: 12,
              outline: "none",
            }}
          />
        </div>
        <div style={{ position: "relative" }}>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              appearance: "none",
              padding: "7px 28px 7px 10px",
              borderRadius: 8,
              border: "1px solid var(--border-default)",
              background: "var(--bg-overlay)",
              color: "var(--text-secondary)",
              fontSize: 12,
              cursor: "pointer",
              outline: "none",
            }}
          >
            <option value="all" style={{ background: "#0f1729", color: "#c9d1d9" }}>All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat} style={{ background: "#0f1729", color: "#c9d1d9" }}>
                {CATEGORY_LABELS[cat] || cat}
              </option>
            ))}
          </select>
          <ChevronDown size={12} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ padding: "4px 12px 8px", display: "flex", gap: 2, flexShrink: 0, borderBottom: "1px solid var(--border-default)" }}>
        {FILTER_TABS.map(({ label, value }) => (
          <button
            key={value}
            onClick={() => setStatusFilter(value)}
            style={{
              padding: "4px 12px",
              borderRadius: 6,
              fontSize: 11,
              fontWeight: statusFilter === value ? 600 : 400,
              border: "none",
              background: statusFilter === value ? "var(--info-muted)" : "transparent",
              color: statusFilter === value ? "var(--info)" : "var(--text-muted)",
              cursor: "pointer",
              transition: "all 0.15s",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Accordion list */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
        {Object.entries(grouped).map(([category, items]) => {
          const isCollapsed = collapsed[category] ?? false;
          const { passed, total } = categoryCount(category);
          const allPassed = passed === total && total > 0;
          return (
            <div key={category}>
              {/* Category header */}
              <button
                onClick={() => toggleCategory(category)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 12px",
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                {isCollapsed
                  ? <ChevronRight size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                  : <ChevronDown size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                }
                <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-secondary)", flex: 1 }}>
                  {CATEGORY_LABELS[category] || category}
                </span>
                <span style={{
                  fontSize: 11,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontWeight: 600,
                  color: allPassed ? "var(--success)" : "var(--text-muted)",
                }}>
                  {passed}/{total}
                </span>
              </button>

              {/* Scenario rows */}
              {!isCollapsed && items.map((scenario) => {
                const status = getScenarioStatus(scenario.id, results);
                const isSelected = selectedId === scenario.id;
                const idParts = scenario.id.toUpperCase().split("-");
                const displayId = `${CATEGORY_ABBREV[scenario.category] || idParts[0]}-${idParts[1] || ""}`;
                return (
                  <button
                    key={scenario.id}
                    onClick={() => onSelect(scenario.id)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 12px 6px 32px",
                      border: "none",
                      background: isSelected ? "var(--info-muted)" : "transparent",
                      cursor: "pointer",
                      textAlign: "left",
                      transition: "background 0.1s",
                      borderLeft: isSelected ? "2px solid var(--info)" : "2px solid transparent",
                    }}
                  >
                    <StatusIcon status={status} />
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 11,
                      color: "var(--text-muted)",
                      flexShrink: 0,
                      width: 42,
                    }}>
                      {displayId}
                    </span>
                    <span style={{
                      fontSize: 12,
                      color: "var(--text-primary)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      flex: 1,
                      minWidth: 0,
                    }}>
                      {scenario.name.replace(/^[A-Z]+-\d+:\s*/, "")}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
        {Object.keys(grouped).length === 0 && (
          <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>
            No scenarios match filters
          </div>
        )}
      </div>
    </div>
  );
}
