// ABOUTME: Visual severity assessment with gauge, factor cards, and override dropdown.
// ABOUTME: Parses AI reasoning into structured visual elements instead of raw markdown.

import { useState } from "react";
import { ChevronDown, ChevronRight, AlertTriangle, Server, Zap, Shield } from "lucide-react";
import type { SeverityAssessment } from "../../types/copilot";
import SkeletonBlock from "./SkeletonBlock";

interface SeveritySectionProps {
  severity: SeverityAssessment | null;
  loading: boolean;
}

const PRIORITY_CONFIG: Record<string, { bg: string; text: string; glow: string; label: string; desc: string }> = {
  P1: { bg: "var(--critical)", text: "#fff", glow: "rgba(239,68,68,0.3)", label: "Critical", desc: "Immediate response required" },
  P2: { bg: "var(--warning)", text: "var(--text-inverse)", glow: "rgba(245,158,11,0.3)", label: "High", desc: "Urgent attention needed" },
  P3: { bg: "var(--info)", text: "#fff", glow: "rgba(59,130,246,0.3)", label: "Medium", desc: "Scheduled response" },
  P4: { bg: "var(--text-muted)", text: "#fff", glow: "rgba(100,116,139,0.3)", label: "Low", desc: "Monitor and assess" },
};

const PRIORITY_OPTIONS = ["P1", "P2", "P3", "P4"];

function extractFactors(reasoning: string): { label: string; detail: string; icon: "alarm" | "device" | "impact" | "context" }[] {
  const factors: { label: string; detail: string; icon: "alarm" | "device" | "impact" | "context" }[] = [];
  const text = reasoning.toLowerCase();

  if (text.includes("critical") && text.includes("alarm")) {
    const pctMatch = reasoning.match(/(\d+)\s*(?:out of|\/)\s*(\d+)/);
    const pct = pctMatch ? `${pctMatch[1]}/${pctMatch[2]}` : "";
    factors.push({
      label: "Critical Alarm Rate",
      detail: pct ? `${pct} alarms are critical severity` : "High proportion of critical alarms detected",
      icon: "alarm",
    });
  }

  if (text.includes("core") || text.includes("aggregation") || text.includes("switch")) {
    const deviceMatch = reasoning.match(/AGG-\d+/g);
    const count = deviceMatch ? new Set(deviceMatch).size : 0;
    factors.push({
      label: "Core Infrastructure",
      detail: count > 0 ? `${count} aggregation switches affected` : "Core network devices involved",
      icon: "device",
    });
  }

  if (text.includes("widespread") || text.includes("multiple") || text.includes("simultaneous")) {
    factors.push({
      label: "Blast Radius",
      detail: "Multiple simultaneous failures across network tier",
      icon: "impact",
    });
  }

  if (text.includes("confidence") || text.includes("root cause")) {
    const confMatch = reasoning.match(/confidence[^.]*?([\d.]+)/i);
    factors.push({
      label: "Root Cause Confidence",
      detail: confMatch ? `${(parseFloat(confMatch[1]) * (parseFloat(confMatch[1]) < 1 ? 100 : 1)).toFixed(0)}% confidence in identified root cause` : "Root cause identified with high confidence",
      icon: "context",
    });
  }

  if (factors.length === 0) {
    factors.push(
      { label: "Assessment", detail: "AI severity determination based on alarm patterns", icon: "context" },
    );
  }

  return factors;
}

const ICON_MAP = {
  alarm: <Zap size={14} />,
  device: <Server size={14} />,
  impact: <AlertTriangle size={14} />,
  context: <Shield size={14} />,
};

const ICON_COLOR_MAP: Record<string, string> = {
  alarm: "var(--critical)",
  device: "var(--info)",
  impact: "var(--warning)",
  context: "var(--ai)",
};

export default function SeveritySection({
  severity,
  loading,
}: SeveritySectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [override, setOverride] = useState<string | null>(null);

  const activePriority = override ?? severity?.severity ?? "P3";
  const config = PRIORITY_CONFIG[activePriority] ?? PRIORITY_CONFIG.P3;
  const factors = severity ? extractFactors(severity.reasoning) : [];
  const severityLevel = activePriority === "P1" ? 1 : activePriority === "P2" ? 0.75 : activePriority === "P3" ? 0.5 : 0.25;

  return (
    <div style={{ borderBottom: "1px solid var(--border-default)", padding: "16px 0" }}>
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
          <span style={{ fontSize: 14, fontWeight: 600 }}>Severity Assessment</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {loading ? (
            <span style={{ fontSize: 12, color: "var(--ai)", display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 12, height: 12, border: "2px solid var(--ai-muted)", borderTopColor: "var(--ai)", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              Generating...
            </span>
          ) : severity ? (
            <span
              style={{
                padding: "2px 8px",
                borderRadius: 4,
                fontSize: 12,
                fontWeight: 700,
                fontFamily: "'JetBrains Mono', monospace",
                background: config.bg,
                color: config.text,
              }}
            >
              {activePriority}
            </span>
          ) : null}
        </div>
      </button>

      {expanded && (
        <div style={{ padding: "14px 16px 4px" }}>
          {loading ? (
            <SkeletonBlock lines={3} />
          ) : severity ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Priority gauge card */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: "var(--bg-base)",
                  border: `1px solid ${config.bg}22`,
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    background: `${config.bg}18`,
                    border: `2px solid ${config.bg}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    boxShadow: `0 0 20px ${config.glow}`,
                  }}
                >
                  <span style={{ fontSize: 22, fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: config.bg }}>
                    {activePriority}
                  </span>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                    {config.label} Severity
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    {config.desc}
                  </div>
                  {/* Severity bar */}
                  <div style={{ display: "flex", gap: 3, marginTop: 8 }}>
                    {[1, 0.75, 0.5, 0.25].map((level) => (
                      <div
                        key={level}
                        style={{
                          flex: 1,
                          height: 4,
                          borderRadius: 2,
                          background: severityLevel >= level ? config.bg : "var(--bg-overlay)",
                          transition: "background 0.3s",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div style={{ position: "relative", flexShrink: 0 }}>
                  <select
                    value={override ?? ""}
                    onChange={(e) => setOverride(e.target.value || null)}
                    style={{
                      appearance: "none",
                      padding: "6px 26px 6px 10px",
                      borderRadius: 8,
                      border: "1px solid var(--border-default)",
                      background: "var(--bg-overlay)",
                      color: "var(--text-secondary)",
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                  >
                    <option value="">Override</option>
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <ChevronDown
                    size={11}
                    style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--text-muted)" }}
                  />
                </div>
              </div>

              {/* Contributing factors */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 8 }}>
                  Contributing Factors
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {factors.map((f, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.02)",
                        border: "1px solid rgba(255,255,255,0.04)",
                      }}
                    >
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 7,
                          background: `${ICON_COLOR_MAP[f.icon]}15`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          color: ICON_COLOR_MAP[f.icon],
                          marginTop: 1,
                        }}
                      >
                        {ICON_MAP[f.icon]}
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
                          {f.label}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.4 }}>
                          {f.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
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
