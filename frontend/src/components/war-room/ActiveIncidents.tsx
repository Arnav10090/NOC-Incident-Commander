// ABOUTME: Active incidents panel showing current investigations with severity and confidence.
// ABOUTME: Polls GET /api/incidents/?status=investigating every 10 seconds.

import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, ChevronRight } from "lucide-react";
import type { Incident } from "../../types/incident";
import { relativeTime } from "../../lib/utils";

const SEVERITY_STYLES: Record<
  string,
  { border: string; badge: string; badgeBg: string; label: string }
> = {
  critical: {
    border: "#EF4444",
    badge: "#EF4444",
    badgeBg: "rgba(239, 68, 68, 0.15)",
    label: "CRITICAL",
  },
  major: {
    border: "#F59E0B",
    badge: "#F59E0B",
    badgeBg: "rgba(245, 158, 11, 0.15)",
    label: "MAJOR",
  },
  minor: {
    border: "#3B82F6",
    badge: "#3B82F6",
    badgeBg: "rgba(59, 130, 246, 0.15)",
    label: "MINOR",
  },
  warning: {
    border: "#F59E0B",
    badge: "#F59E0B",
    badgeBg: "rgba(245, 158, 11, 0.15)",
    label: "WARNING",
  },
};

const STATUS_STYLES: Record<
  string,
  { color: string; bg: string; label: string }
> = {
  investigating: {
    color: "#F59E0B",
    bg: "rgba(245, 158, 11, 0.12)",
    label: "Investigating",
  },
  awaiting_approval: {
    color: "#F59E0B",
    bg: "rgba(245, 158, 11, 0.12)",
    label: "Awaiting Approval",
  },
  identified: {
    color: "#3B82F6",
    bg: "rgba(59, 130, 246, 0.12)",
    label: "Identified",
  },
  resolved: {
    color: "#10B981",
    bg: "rgba(16, 185, 129, 0.12)",
    label: "Resolved",
  },
  approved: {
    color: "#10B981",
    bg: "rgba(16, 185, 129, 0.12)",
    label: "Approved",
  },
  rejected: {
    color: "#EF4444",
    bg: "rgba(239, 68, 68, 0.12)",
    label: "Rejected",
  },
  escalated: {
    color: "#EF4444",
    bg: "rgba(239, 68, 68, 0.12)",
    label: "Escalated",
  },
};

interface Props {
  incidents: Incident[];
  loading: boolean;
}

export default function ActiveIncidents({ incidents, loading }: Props) {
  const navigate = useNavigate();

  return (
    <div
      style={{
        width: 280,
        minWidth: 280,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "10px 12px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <AlertTriangle size={14} style={{ color: "var(--warning)" }} />
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: "var(--text-secondary)",
            textTransform: "uppercase",
            letterSpacing: "0.5px",
          }}
        >
          Active Incidents
        </span>
        <span
          style={{
            marginLeft: "auto",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
            color: "var(--text-muted)",
          }}
        >
          {incidents.length}
        </span>
      </div>

      {/* Incident list */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              style={{
                height: 72,
                margin: "4px 8px",
                background: "var(--bg-overlay)",
                borderRadius: 4,
                animation: "pulse 1.5s ease-in-out infinite",
              }}
            />
          ))
        ) : incidents.length === 0 ? (
          <div
            style={{
              padding: 24,
              textAlign: "center",
              color: "var(--success)",
              fontSize: 13,
            }}
          >
            No active incidents
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {incidents.map((inc, i) => {
              const severityKey =
                inc.status === "escalated"
                  ? "critical"
                  : inc.top_candidate && inc.top_candidate.confidence < 0.5
                    ? "major"
                    : inc.top_candidate && inc.top_candidate.confidence >= 0.7
                      ? "minor"
                      : "major";
              const severity = SEVERITY_STYLES[severityKey];
              const status =
                STATUS_STYLES[inc.status] ?? STATUS_STYLES.investigating;

              return (
                <motion.div
                  key={inc.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => navigate(`/incidents/${inc.id}`)}
                  style={{
                    padding: "10px 12px 10px 0",
                    borderBottom: "1px solid var(--border-default)",
                    borderLeft: `3px solid ${severity.border}`,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    transition: "background 0.1s",
                    paddingLeft: 12,
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.background = "var(--bg-overlay)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.background = "transparent")
                  }
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Top row: ID + badges */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 4,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--text-primary)",
                        }}
                      >
                        {inc.id.slice(0, 8)}
                      </span>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 600,
                          padding: "1px 5px",
                          borderRadius: 2,
                          background: severity.badgeBg,
                          color: severity.badge,
                          letterSpacing: "0.04em",
                        }}
                      >
                        {severity.label}
                      </span>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 500,
                          padding: "1px 5px",
                          borderRadius: 2,
                          background: status.bg,
                          color: status.color,
                        }}
                      >
                        {status.label}
                      </span>
                    </div>

                    {/* Root cause candidate or analyzing */}
                    {inc.top_candidate ? (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          marginBottom: 2,
                        }}
                      >
                        {inc.top_candidate.device_name}
                        <span
                          style={{
                            marginLeft: 6,
                            fontSize: 10,
                            color: confidenceColor(
                              inc.top_candidate.confidence
                            ),
                          }}
                        >
                          {(inc.top_candidate.confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          fontStyle: "italic",
                          marginBottom: 2,
                        }}
                      >
                        Analyzing...
                      </div>
                    )}

                    {/* Summary line */}
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        display: "flex",
                        gap: 4,
                      }}
                    >
                      <span>{inc.alarm_count} alarms</span>
                      <span style={{ color: "var(--border-default)" }}>
                        &middot;
                      </span>
                      <span>{relativeTime(inc.created_at)}</span>
                      {inc.affected_device_count > 0 && (
                        <>
                          <span style={{ color: "var(--border-default)" }}>
                            &middot;
                          </span>
                          <span>{inc.affected_device_count} devices</span>
                        </>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    size={14}
                    style={{ color: "var(--text-muted)", flexShrink: 0 }}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}

function confidenceColor(confidence: number): string {
  if (confidence >= 0.8) return "var(--success)";
  if (confidence >= 0.5) return "var(--warning)";
  return "var(--critical)";
}
