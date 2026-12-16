// ABOUTME: Severity assessment section showing AI-assigned priority with override capability.
// ABOUTME: Displays P1-P4 badge, reasoning text, and a client-side override dropdown.

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { SeverityAssessment } from "../../types/copilot";
import AiBadge from "./AiBadge";
import SkeletonBlock from "./SkeletonBlock";

interface SeveritySectionProps {
  severity: SeverityAssessment | null;
  loading: boolean;
}

const PRIORITY_COLORS: Record<string, { bg: string; text: string }> = {
  P1: { bg: "var(--critical)", text: "#fff" },
  P2: { bg: "var(--warning)", text: "var(--text-inverse)" },
  P3: { bg: "var(--info)", text: "#fff" },
  P4: { bg: "var(--text-muted)", text: "#fff" },
};

const PRIORITY_OPTIONS = ["P1", "P2", "P3", "P4"];

export default function SeveritySection({
  severity,
  loading,
}: SeveritySectionProps) {
  const [expanded, setExpanded] = useState(true);
  const [override, setOverride] = useState<string | null>(null);

  const activePriority = override ?? severity?.severity ?? "P3";
  const colors = PRIORITY_COLORS[activePriority] ?? PRIORITY_COLORS.P3;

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
            Severity Assessment
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {loading ? (
            <span
              style={{
                fontSize: 12,
                color: "var(--ai)",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  border: "2px solid var(--ai-muted)",
                  borderTopColor: "var(--ai)",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite",
                }}
              />
              Generating...
            </span>
          ) : severity ? (
            <>
              <AiBadge>{severity.model}</AiBadge>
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
                  background: colors.bg,
                  color: colors.text,
                }}
              >
                {activePriority}
              </span>
            </>
          ) : null}
        </div>
      </button>

      {expanded && (
        <div style={{ padding: "12px 16px 0 16px" }}>
          {loading ? (
            <SkeletonBlock lines={3} />
          ) : severity ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "4px 14px",
                    borderRadius: 6,
                    fontSize: 16,
                    fontWeight: 700,
                    fontFamily: "'JetBrains Mono', monospace",
                    background: colors.bg,
                    color: colors.text,
                  }}
                >
                  {activePriority}
                </span>

                <div style={{ position: "relative" }}>
                  <select
                    value={override ?? ""}
                    onChange={(e) =>
                      setOverride(e.target.value || null)
                    }
                    style={{
                      appearance: "none",
                      padding: "4px 24px 4px 10px",
                      borderRadius: 6,
                      border: "1px solid var(--border-default)",
                      background: "var(--bg-base)",
                      color: "var(--text-secondary)",
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                  >
                    <option value="">Override</option>
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    style={{
                      position: "absolute",
                      right: 6,
                      top: "50%",
                      transform: "translateY(-50%)",
                      pointerEvents: "none",
                      color: "var(--text-muted)",
                    }}
                  />
                </div>
              </div>

              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-secondary)",
                  lineHeight: 1.6,
                }}
              >
                {severity.reasoning}
              </p>
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
              No severity assessment available.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
