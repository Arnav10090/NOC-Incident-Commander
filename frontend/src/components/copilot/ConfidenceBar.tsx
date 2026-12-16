// ABOUTME: Horizontal confidence bar with percentage label and threshold warning.
// ABOUTME: Color shifts from red (<60%) to yellow (<80%) to green (>=80%).

interface ConfidenceBarProps {
  value: number;
  label?: string;
}

function barColor(pct: number): string {
  if (pct < 60) return "var(--critical)";
  if (pct < 80) return "var(--warning)";
  return "var(--success)";
}

export default function ConfidenceBar({ value, label }: ConfidenceBarProps) {
  const pct = Math.round(value * 1000) / 10;
  const color = barColor(pct);

  return (
    <div>
      {label && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 6,
          }}
        >
          <span
            style={{
              fontSize: 11,
              fontWeight: 500,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              color: "var(--text-muted)",
            }}
          >
            {label}
          </span>
          <span
            style={{
              fontSize: 16,
              fontWeight: 700,
              fontFamily: "'JetBrains Mono', monospace",
              color,
            }}
          >
            {pct.toFixed(1)}%
          </span>
        </div>
      )}
      <div
        style={{
          height: 6,
          borderRadius: 3,
          background: "var(--bg-overlay)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            borderRadius: 3,
            background: color,
            transition: "width 0.6s ease-out",
          }}
        />
      </div>
      {pct < 70 && (
        <p
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            marginTop: 4,
          }}
        >
          Below the 70% auto-escalation threshold. Senior review is recommended.
        </p>
      )}
    </div>
  );
}
