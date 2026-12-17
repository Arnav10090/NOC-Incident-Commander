// ABOUTME: Compact grid showing per-scenario engine results (top-1 and top-3 match).
// ABOUTME: Color-coded cells: green for correct, red for wrong, gray for not run.

import { useNavigate } from "react-router-dom";
import type { Scenario, ScenarioResult } from "../../types/scenario";

const CATEGORY_LABELS: Record<string, string> = {
  single_fault: "SF",
  multi_fault: "MF",
  silent_failure: "SiF",
  maintenance_decoy: "MD",
  backup_path: "BP",
  shared_risk: "SR",
  cascading: "CA",
  ambiguous: "AM",
};

interface Props {
  scenarios: Scenario[];
  results: Map<string, ScenarioResult>;
}

export default function ResultsMatrix({ scenarios, results }: Props) {
  const navigate = useNavigate();

  if (scenarios.length === 0) {
    return (
      <div
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border-default)",
          borderRadius: 4,
          padding: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 200,
          color: "var(--text-muted)",
          fontSize: 13,
        }}
      >
        No scenario data available
      </div>
    );
  }

  return (
    <div
      style={{
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
        padding: 16,
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "var(--text-muted)",
          display: "block",
          marginBottom: 12,
        }}
      >
        Results Matrix
      </span>
      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 10,
          }}
        >
          <thead>
            <tr>
              <th
                style={{
                  textAlign: "left",
                  padding: "4px 8px",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  fontSize: 10,
                  borderBottom: "1px solid var(--border-default)",
                }}
              >
                Scenario
              </th>
              <th
                style={{
                  textAlign: "center",
                  padding: "4px 8px",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  fontSize: 10,
                  borderBottom: "1px solid var(--border-default)",
                  width: 60,
                }}
              >
                Top-1
              </th>
              <th
                style={{
                  textAlign: "center",
                  padding: "4px 8px",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  fontSize: 10,
                  borderBottom: "1px solid var(--border-default)",
                  width: 60,
                }}
              >
                Top-3
              </th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => {
              const result = results.get(s.id);
              return (
                <tr
                  key={s.id}
                  onClick={() => navigate(`/scenarios?id=${s.id}`)}
                  style={{ cursor: "pointer" }}
                >
                  <td
                    style={{
                      padding: "3px 8px",
                      color: "var(--text-secondary)",
                      borderBottom: "1px solid var(--border-default)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      maxWidth: 180,
                    }}
                  >
                    <span
                      style={{
                        color: "var(--text-muted)",
                        marginRight: 4,
                      }}
                    >
                      {CATEGORY_LABELS[s.category] || ""}
                    </span>
                    {s.name}
                  </td>
                  <td
                    style={{
                      textAlign: "center",
                      padding: "3px 8px",
                      borderBottom: "1px solid var(--border-default)",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        width: 14,
                        height: 14,
                        borderRadius: 2,
                        background: !result
                          ? "var(--bg-overlay)"
                          : result.top1_match
                            ? "var(--success)"
                            : "var(--critical)",
                      }}
                    />
                  </td>
                  <td
                    style={{
                      textAlign: "center",
                      padding: "3px 8px",
                      borderBottom: "1px solid var(--border-default)",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        width: 14,
                        height: 14,
                        borderRadius: 2,
                        background: !result
                          ? "var(--bg-overlay)"
                          : result.top3_match
                            ? "var(--success)"
                            : "var(--critical)",
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
