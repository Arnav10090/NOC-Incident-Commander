// ABOUTME: Expandable results matrix grouped by scenario category with All/Failing toggle.
// ABOUTME: Each category collapses to a summary row with pass count badge; expands to show individual results.

import { useState, useMemo } from "react";
import { ChevronRight, Check, X } from "lucide-react";
import type { Scenario, ScenarioResult } from "../../types/scenario";

const CATEGORY_ABBR: Record<string, string> = {
  ambiguous: "AM",
  backup_path: "BP",
  cascading: "CA",
  maintenance_decoy: "MD",
  multi_fault: "MF",
  shared_risk: "SR",
  silent_failure: "SiF",
  single_fault: "SF",
};

const CATEGORY_NAMES: Record<string, string> = {
  ambiguous: "Ambiguous",
  backup_path: "Backup Path",
  cascading: "Cascading",
  maintenance_decoy: "Maint. Decoy",
  multi_fault: "Multi-Fault",
  shared_risk: "Shared Risk",
  silent_failure: "Silent Failure",
  single_fault: "Single Fault",
};

interface CategoryGroup {
  key: string;
  abbr: string;
  name: string;
  scenarios: Scenario[];
  passed: number;
  total: number;
  hasFailing: boolean;
}

interface Props {
  scenarios: Scenario[];
  results: Map<string, ScenarioResult>;
}

export default function ResultsMatrix({ scenarios, results }: Props) {
  const [filter, setFilter] = useState<"all" | "failing">("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    const map = new Map<string, Scenario[]>();
    for (const s of scenarios) {
      const list = map.get(s.category) || [];
      list.push(s);
      map.set(s.category, list);
    }

    const sorted = Array.from(map.entries())
      .map(([cat, items]): CategoryGroup => {
        const passed = items.filter((s) => {
          const r = results.get(s.id);
          return r?.top1_match === true;
        }).length;
        return {
          key: cat,
          abbr: CATEGORY_ABBR[cat] || cat.slice(0, 2).toUpperCase(),
          name: CATEGORY_NAMES[cat] || cat,
          scenarios: items,
          passed,
          total: items.length,
          hasFailing: passed < items.length,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return sorted;
  }, [scenarios, results]);

  const totalPassing = groups.reduce((sum, g) => sum + g.passed, 0);
  const categoryCount = groups.length;

  const visibleGroups = filter === "failing" ? groups.filter((g) => g.hasFailing) : groups;

  function toggleExpand(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const expandedSet = filter === "failing"
    ? new Set([...expanded, ...visibleGroups.map((g) => g.key)])
    : expanded;

  if (scenarios.length === 0) {
    return (
      <div style={{
        background: "var(--bg-surface)", border: "1px solid var(--border-default)",
        borderRadius: 12, padding: 24, display: "flex", alignItems: "center",
        justifyContent: "center", minHeight: 200, color: "var(--text-muted)", fontSize: 13,
      }}>
        No scenario data available
      </div>
    );
  }

  return (
    <div style={{
      background: "var(--bg-surface)", border: "1px solid var(--border-default)",
      borderRadius: 12, padding: 16, display: "flex", flexDirection: "column",
      overflow: "hidden",
    }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>
            Results matrix
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
            {scenarios.length} scenarios · {categoryCount} categories · {totalPassing} passing
          </div>
        </div>
        <div style={{ display: "flex", gap: 0, borderRadius: 6, overflow: "hidden", border: "1px solid var(--border-default)" }}>
          {(["all", "failing"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: "5px 12px", fontSize: 11, fontWeight: 500, border: "none", cursor: "pointer",
                background: filter === f ? "var(--bg-overlay)" : "transparent",
                color: filter === f ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              {f === "all" ? "All" : "Failing only"}
            </button>
          ))}
        </div>
      </div>

      {/* Table header */}
      <div style={{ display: "flex", padding: "6px 8px", borderBottom: "1px solid var(--border-default)" }}>
        <span style={{ flex: 1, fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
          Scenario
        </span>
        <span style={{ width: 56, textAlign: "center", fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
          Top-1
        </span>
        <span style={{ width: 56, textAlign: "center", fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
          Top-3
        </span>
      </div>

      {/* Scrollable body */}
      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        {visibleGroups.map((group) => {
          const isOpen = expandedSet.has(group.key);
          const allPassed = group.passed === group.total;
          const badgeColor = allPassed ? "var(--success)" : "var(--warning)";
          const badgeBg = allPassed ? "var(--success-muted)" : "var(--warning-muted)";

          return (
            <div key={group.key}>
              {/* Category row */}
              <div
                onClick={() => toggleExpand(group.key)}
                style={{
                  display: "flex", alignItems: "center", padding: "8px 8px",
                  cursor: "pointer", borderBottom: "1px solid rgba(255,255,255,0.03)",
                  transition: "background 0.1s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-overlay)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              >
                <ChevronRight
                  size={14}
                  style={{
                    color: "var(--text-muted)", marginRight: 8, flexShrink: 0,
                    transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                    transition: "transform 0.15s ease",
                  }}
                />
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
                  color: "var(--text-muted)", width: 28, flexShrink: 0,
                }}>
                  {group.abbr}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0 }}>
                  {group.name}
                </span>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 600,
                  padding: "2px 8px", borderRadius: 10, color: badgeColor, background: badgeBg,
                  border: `1px solid ${badgeColor}20`,
                }}>
                  {group.passed}/{group.total}
                </span>
              </div>

              {/* Expanded scenario rows */}
              {isOpen && group.scenarios.map((s) => {
                const r = results.get(s.id);
                const top1Pass = r?.top1_match === true;
                const top3Pass = r?.top3_match === true;
                const failed = r && (!top1Pass || !top3Pass);
                const idLabel = s.id.toUpperCase();

                return (
                  <div
                    key={s.id}
                    style={{
                      display: "flex", alignItems: "center", padding: "6px 8px 6px 50px",
                      borderBottom: "1px solid rgba(255,255,255,0.02)",
                      background: failed ? "rgba(239,68,68,0.04)" : "transparent",
                    }}
                  >
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 600,
                      color: failed ? "var(--critical)" : "var(--text-muted)",
                      width: 48, flexShrink: 0,
                    }}>
                      {idLabel}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {s.name.replace(/^[A-Z]+-\d+:\s*/, "")}
                    </span>
                    <span style={{ width: 56, textAlign: "center", flexShrink: 0 }}>
                      {!r ? (
                        <span style={{ color: "var(--text-muted)", fontSize: 11 }}>—</span>
                      ) : top1Pass ? (
                        <Check size={14} style={{ color: "var(--success)" }} strokeWidth={2.5} />
                      ) : (
                        <X size={14} style={{ color: "var(--critical)" }} strokeWidth={2.5} />
                      )}
                    </span>
                    <span style={{ width: 56, textAlign: "center", flexShrink: 0 }}>
                      {!r ? (
                        <span style={{ color: "var(--text-muted)", fontSize: 11 }}>—</span>
                      ) : top3Pass ? (
                        <Check size={14} style={{ color: "var(--success)" }} strokeWidth={2.5} />
                      ) : (
                        <X size={14} style={{ color: "var(--critical)" }} strokeWidth={2.5} />
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}

        {visibleGroups.length === 0 && (
          <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>
            No failing scenarios
          </div>
        )}
      </div>
    </div>
  );
}
