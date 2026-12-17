// ABOUTME: Runbook suggestions section showing matched procedures with relevance scores.
// ABOUTME: Displays matched-on tags and expandable runbook cards with excerpts.

import { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import type { RunbookMatch } from "../../types/copilot";

interface RunbookSectionProps {
  runbooks: RunbookMatch[];
  deviceType: string;
  faultType: string;
  loading: boolean;
}

function relevanceColor(score: number): string {
  if (score >= 0.85) return "var(--success)";
  if (score >= 0.7) return "var(--chart-3)";
  return "var(--info)";
}

function RunbookCard({ runbook }: { runbook: RunbookMatch }) {
  const [showMore, setShowMore] = useState(false);
  const pct = Math.round(runbook.relevance_score * 100);
  const color = relevanceColor(runbook.relevance_score);

  return (
    <div
      style={{
        padding: 14,
        borderRadius: 8,
        border: "1px solid var(--border-default)",
        background: "var(--bg-base)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 700,
            fontFamily: "'JetBrains Mono', monospace",
            background: color,
            color: "#fff",
            minWidth: 38,
          }}
        >
          {pct}%
        </span>
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {runbook.title}
        </span>
      </div>

      <p
        style={{
          fontSize: 13,
          color: "var(--text-secondary)",
          lineHeight: 1.5,
          display: "-webkit-box",
          WebkitLineClamp: showMore ? undefined : 3,
          WebkitBoxOrient: "vertical" as const,
          overflow: showMore ? "visible" : "hidden",
        }}
      >
        &ldquo;{runbook.excerpt}&rdquo;
      </p>

      <button
        onClick={() => setShowMore(!showMore)}
        style={{
          background: "none",
          border: "none",
          color: "var(--ai)",
          fontSize: 12,
          cursor: "pointer",
          padding: 0,
          display: "flex",
          alignItems: "center",
          gap: 4,
        }}
      >
        {showMore ? "Show less" : "Show more"}
        {showMore ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 12,
          color: "var(--text-muted)",
        }}
      >
        <FileText size={12} />
        <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>
          {runbook.source}
        </span>
      </div>
    </div>
  );
}

export default function RunbookSection({
  runbooks,
  deviceType,
  faultType,
  loading,
}: RunbookSectionProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      style={{
        borderBottom: "1px solid var(--border-default)",
        padding: "16px 0",
      }}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: "0 16px",
          color: "var(--text-primary)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span style={{ fontSize: 14, fontWeight: 600 }}>
            Relevant Runbooks
          </span>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minWidth: 22,
            height: 22,
            borderRadius: 11,
            fontSize: 12,
            fontWeight: 600,
            background: "var(--bg-overlay)",
            color: "var(--text-secondary)",
          }}
        >
          {runbooks.length}
        </span>
      </button>

      {expanded && (
        <div style={{ padding: "12px 16px 0 16px" }}>
          {loading ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  style={{
                    height: 80,
                    borderRadius: 8,
                    background: "var(--bg-overlay)",
                    animation: "pulse 1.5s ease-in-out infinite",
                    animationDelay: `${i * 0.2}s`,
                  }}
                />
              ))}
            </div>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              {deviceType && faultType && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  Matched on{" "}
                  <code
                    style={{
                      padding: "1px 6px",
                      borderRadius: 3,
                      background: "var(--bg-overlay)",
                      fontSize: 11,
                    }}
                  >
                    device_type={deviceType}
                  </code>
                  <span style={{ color: "var(--border-active)" }}>&middot;</span>
                  <code
                    style={{
                      padding: "1px 6px",
                      borderRadius: 3,
                      background: "var(--bg-overlay)",
                      fontSize: 11,
                    }}
                  >
                    fault_type={faultType}
                  </code>
                </div>
              )}
              {runbooks.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  No matching runbooks found.
                </p>
              ) : (
                runbooks.map((rb, i) => <RunbookCard key={i} runbook={rb} />)
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
