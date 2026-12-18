// ABOUTME: Comparison table showing engine performance versus baseline methods.
// ABOUTME: Highlights our engine row, shows "Not run / Run baseline" for missing baselines.

import type { EvalSummary } from "../../types/scenario";

interface Props {
  data: EvalSummary | null;
}

function Cell({
  value,
  format,
  highlight,
}: {
  value: number | null;
  format: "percent" | "decimal" | "ms";
  highlight?: boolean;
}) {
  if (value === null || value === undefined) {
    return (
      <td
        style={{
          padding: "8px 14px",
          textAlign: "right",
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 13,
          color: "var(--text-muted)",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        —
      </td>
    );
  }

  let display: string;
  if (format === "percent") display = `${(value * 100).toFixed(1)}%`;
  else if (format === "ms") display = `${value.toFixed(0)}ms`;
  else display = value.toFixed(3);

  return (
    <td
      style={{
        padding: "8px 14px",
        textAlign: "right",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 13,
        fontFeatureSettings: "'tnum'",
        color: highlight ? "var(--success)" : "var(--text-primary)",
        borderBottom: "1px solid var(--border-default)",
      }}
    >
      {display}
    </td>
  );
}

export default function BaselineTable({ data }: Props) {
  if (!data) {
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
        Run scenarios to generate baseline comparison
      </div>
    );
  }

  const random = data.baselines?.random_guess;
  const connected = data.baselines?.most_connected;

  const rows = [
    {
      name: "Our Engine",
      top1: data.top1_accuracy,
      top3: data.top3_accuracy,
      mrr: data.mean_mrr,
      mttr: data.mean_mttr_ms,
      isEngine: true,
    },
    {
      name: "Random Guess",
      top1: random?.top1_accuracy ?? null,
      top3: random?.top3_accuracy ?? null,
      mrr: random?.mean_mrr ?? null,
      mttr: null,
      isEngine: false,
    },
    {
      name: "Most-Connected",
      top1: connected?.top1_accuracy ?? null,
      top3: connected?.top3_accuracy ?? null,
      mrr: connected?.mean_mrr ?? null,
      mttr: null,
      isEngine: false,
    },
  ];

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
        Baseline Comparison
      </span>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            {["Method", "Top-1", "Top-3", "MRR", "MTTR"].map((h) => (
              <th
                key={h}
                style={{
                  textAlign: h === "Method" ? "left" : "right",
                  padding: "6px 14px",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  fontSize: 10,
                  letterSpacing: "0.08em",
                  borderBottom: "1px solid var(--border-default)",
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.name}
              style={{
                background: row.isEngine ? "var(--info-muted)" : "transparent",
              }}
            >
              <td
                style={{
                  padding: "8px 14px",
                  fontSize: 13,
                  fontWeight: row.isEngine ? 600 : 400,
                  color: row.isEngine
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                  borderBottom: "1px solid var(--border-default)",
                }}
              >
                {row.name}
              </td>
              <Cell
                value={row.top1}
                format="percent"
                highlight={
                  row.isEngine &&
                  row.top1 !== null &&
                  (random?.top1_accuracy ?? 0) < (row.top1 ?? 0)
                }
              />
              <Cell
                value={row.top3}
                format="percent"
                highlight={
                  row.isEngine &&
                  row.top3 !== null &&
                  (random?.top3_accuracy ?? 0) < (row.top3 ?? 0)
                }
              />
              <Cell
                value={row.mrr}
                format="decimal"
                highlight={
                  row.isEngine &&
                  row.mrr !== null &&
                  (random?.mean_mrr ?? 0) < (row.mrr ?? 0)
                }
              />
              <Cell
                value={row.mttr}
                format="ms"
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
