// ABOUTME: Incident detail page showing full investigation view with AI Copilot panel.
// ABOUTME: Fetches incident data, displays candidates, topology, signals, and copilot sidebar.

import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Sparkles,
  Shield,
  CheckCircle,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import type { Incident, Candidate, TimelineEvent } from "../types/incident";
import type { Topology } from "../types/topology";
import { incidentsApi, topologyApi } from "../lib/api";
import CopilotPanel from "../components/copilot/CopilotPanel";
import ConfidenceBar from "../components/copilot/ConfidenceBar";

const STATUS_STYLES: Record<
  string,
  { color: string; bg: string; label: string }
> = {
  investigating: {
    color: "var(--warning)",
    bg: "var(--warning-muted)",
    label: "INVESTIGATING",
  },
  awaiting_approval: {
    color: "var(--info)",
    bg: "var(--info-muted)",
    label: "AWAITING APPROVAL",
  },
  approved: {
    color: "var(--success)",
    bg: "var(--success-muted)",
    label: "APPROVED",
  },
  rejected: {
    color: "var(--critical)",
    bg: "var(--critical-muted)",
    label: "REJECTED",
  },
  escalated: {
    color: "var(--critical)",
    bg: "var(--critical-muted)",
    label: "ESCALATED",
  },
};

function SignalBar({ label, value }: { label: string; value: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <span
        style={{
          fontSize: 12,
          color: "var(--text-secondary)",
          minWidth: 100,
        }}
      >
        {label}
      </span>
      <div
        style={{
          flex: 1,
          height: 6,
          borderRadius: 3,
          background: "var(--bg-overlay)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${value * 100}%`,
            borderRadius: 3,
            background:
              value > 0.7
                ? "var(--success)"
                : value > 0.4
                  ? "var(--info)"
                  : "var(--warning)",
            transition: "width 0.6s ease-out",
          }}
        />
      </div>
      <span
        style={{
          fontSize: 12,
          fontFamily: "'JetBrains Mono', monospace",
          color: "var(--text-primary)",
          fontWeight: 600,
          minWidth: 36,
          textAlign: "right",
        }}
      >
        {value.toFixed(2)}
      </span>
    </div>
  );
}

function CandidateCard({
  candidate,
  rank,
  selected,
  onSelect,
}: {
  candidate: Candidate;
  rank: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const pct = (candidate.confidence * 100).toFixed(1);

  const reasonLabels: string[] = [];
  if (candidate.signals.direct_evidence > 0.5)
    reasonLabels.push("direct evidence");
  if (candidate.signals.time_first > 0.5) reasonLabels.push("time-first");
  if (candidate.signals.coverage > 0.5) reasonLabels.push("high coverage");

  return (
    <button
      onClick={onSelect}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: 12,
        borderRadius: 8,
        border: selected
          ? "1px solid var(--ai)"
          : "1px solid var(--border-default)",
        background: selected ? "var(--ai-muted)" : "var(--bg-base)",
        cursor: "pointer",
        textAlign: "left",
        width: "100%",
        transition: "border-color 0.2s, background 0.2s",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              fontSize: 12,
              color: "var(--text-muted)",
              fontWeight: 500,
            }}
          >
            {rank}
          </span>
          <span
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: "var(--text-primary)",
            }}
          >
            {candidate.device_name}
          </span>
        </div>
        <span
          style={{
            fontSize: 14,
            fontWeight: 700,
            fontFamily: "'JetBrains Mono', monospace",
            color: "var(--text-primary)",
          }}
        >
          {pct}%
        </span>
      </div>

      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
        {candidate.device_type.replace("_", " ")} &middot;{" "}
        {candidate.signals.direct_evidence > 0.5 ? "link_down" : "inferred"}
      </div>

      <div
        style={{
          height: 4,
          borderRadius: 2,
          background: "var(--bg-overlay)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${candidate.confidence * 100}%`,
            borderRadius: 2,
            background:
              candidate.confidence > 0.7
                ? "var(--success)"
                : candidate.confidence > 0.4
                  ? "var(--info)"
                  : "var(--warning)",
          }}
        />
      </div>

      {reasonLabels.length > 0 && (
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {reasonLabels.map((label) => (
            <span
              key={label}
              style={{
                fontSize: 10,
                padding: "1px 6px",
                borderRadius: 3,
                background: "var(--bg-overlay)",
                color: "var(--text-muted)",
                fontWeight: 500,
              }}
            >
              {label}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

export default function IncidentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [incident, setIncident] = useState<Incident | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState(0);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      const [inc, tl] = await Promise.all([
        incidentsApi.get(id),
        incidentsApi.getTimeline(id),
      ]);
      setIncident(inc);
      setTimeline(tl);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incident");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div
        style={{
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-muted)",
        }}
      >
        Loading incident...
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div
        style={{
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          color: "var(--text-muted)",
        }}
      >
        <AlertTriangle size={24} style={{ color: "var(--critical)" }} />
        <span>{error ?? "Incident not found"}</span>
        <button
          onClick={() => navigate("/")}
          style={{
            padding: "6px 16px",
            borderRadius: 6,
            border: "1px solid var(--border-default)",
            background: "var(--bg-surface)",
            color: "var(--text-secondary)",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          Back to War Room
        </button>
      </div>
    );
  }

  const statusStyle = STATUS_STYLES[incident.status] ?? STATUS_STYLES.investigating;
  const topCandidate =
    incident.top_candidate ?? incident.candidates[0] ?? null;
  const activeCandidate = incident.candidates[selectedCandidate] ?? topCandidate;
  const startedAt = new Date(incident.created_at).toLocaleString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  const duration = incident.created_at
    ? formatDuration(
        (Date.now() - new Date(incident.created_at).getTime()) / 1000
      )
    : "—";

  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-deepest)",
        overflow: "hidden",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 20px",
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-base)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            onClick={() => navigate("/")}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--text-muted)",
              display: "flex",
              padding: 4,
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <span
            style={{
              fontSize: 16,
              fontWeight: 600,
              fontFamily: "'JetBrains Mono', monospace",
            }}
          >
            {incident.id}
          </span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 4,
              color: statusStyle.color,
              background: statusStyle.bg,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            {statusStyle.label}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            fontSize: 13,
            color: "var(--text-secondary)",
          }}
        >
          <span>
            {incident.affected_device_count} devices &middot;{" "}
            {incident.alarm_count} alarms &middot; started {startedAt} UTC
            &middot; {duration}
          </span>
          <button
            onClick={() => setCopilotOpen(!copilotOpen)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 14px",
              borderRadius: 8,
              border: copilotOpen
                ? "1px solid var(--ai)"
                : "1px solid var(--border-default)",
              background: copilotOpen ? "var(--ai-muted)" : "var(--bg-surface)",
              color: copilotOpen ? "var(--ai)" : "var(--text-secondary)",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 500,
              transition: "all 0.2s",
            }}
          >
            <Sparkles size={14} />
            AI Copilot
          </button>
        </div>
      </div>

      {/* Main content area */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Left sidebar — candidates + alarms */}
        <div
          style={{
            width: 280,
            borderRight: "1px solid var(--border-default)",
            background: "var(--bg-base)",
            overflowY: "auto",
            flexShrink: 0,
          }}
        >
          <div style={{ padding: 16 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                }}
              >
                Root Cause Candidates
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                }}
              >
                {incident.candidates.length}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {incident.candidates.map((c, i) => (
                <CandidateCard
                  key={c.device_id}
                  candidate={c}
                  rank={i + 1}
                  selected={i === selectedCandidate}
                  onSelect={() => setSelectedCandidate(i)}
                />
              ))}
            </div>
          </div>

          {timeline.length > 0 && (
            <div style={{ padding: "0 16px 16px" }}>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                  display: "block",
                  marginBottom: 10,
                }}
              >
                Timeline
              </span>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                {timeline.slice(0, 10).map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      padding: "6px 8px",
                      borderLeft: "2px solid var(--border-default)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10,
                        color: "var(--text-muted)",
                        fontFamily: "'JetBrains Mono', monospace",
                        marginBottom: 2,
                      }}
                    >
                      {new Date(ev.timestamp).toLocaleTimeString("en-US", {
                        hour12: false,
                        timeZone: "UTC",
                      })}
                    </div>
                    {ev.description}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Center — signal scores panel */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          {activeCandidate && (
            <>
              <div
                style={{
                  padding: 20,
                  borderRadius: 10,
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-surface)",
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Signal Scores — {activeCandidate.device_name}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <SignalBar
                    label="Direct evidence"
                    value={activeCandidate.signals.direct_evidence}
                  />
                  <SignalBar
                    label="Time-first"
                    value={activeCandidate.signals.time_first}
                  />
                  <SignalBar
                    label="Centrality"
                    value={activeCandidate.signals.precision}
                  />
                  <SignalBar
                    label="Coverage"
                    value={activeCandidate.signals.coverage}
                  />
                </div>
              </div>

              <div
                style={{
                  padding: 20,
                  borderRadius: 10,
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-surface)",
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Engine Confidence
                </div>
                <ConfidenceBar value={activeCandidate.confidence} />
              </div>

              <div
                style={{
                  padding: 20,
                  borderRadius: 10,
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-surface)",
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Blast Radius
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        marginBottom: 4,
                      }}
                    >
                      Devices in radius
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {Math.round(
                        activeCandidate.signals.coverage *
                          incident.affected_device_count
                      )}{" "}
                      of {incident.affected_device_count}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        marginBottom: 4,
                      }}
                    >
                      Coverage
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {Math.round(activeCandidate.signals.coverage * 100)}%
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        marginBottom: 4,
                      }}
                    >
                      Redundant paths
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {activeCandidate.signals.coverage < 0.5 ? "yes" : "no"}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        marginBottom: 4,
                      }}
                    >
                      First alarm
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {startedAt}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right — Copilot panel */}
        {copilotOpen && (
          <CopilotPanel
            incident={incident}
            onClose={() => setCopilotOpen(false)}
          />
        )}
      </div>

      {/* Bottom action bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 20px",
          borderTop: "1px solid var(--border-default)",
          background: "var(--bg-base)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>
          <ActionButton
            icon={<CheckCircle size={14} />}
            label="Acknowledge"
            variant="outline"
          />
          <ActionButton
            icon={<Shield size={14} />}
            label="Assign"
            variant="outline"
          />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <ActionButton
            label="Create ServiceNow ticket"
            variant="primary"
            onClick={() => {
              /* ticket flow handled in copilot panel */
            }}
          />
          <ActionButton
            icon={<AlertTriangle size={14} />}
            label="Escalate to P1"
            variant="danger"
            onClick={() => incidentsApi.escalate(incident.id).then(fetchData)}
          />
          <ActionButton
            label="Resolve incident"
            variant="outline"
            onClick={() => {
              /* resolve flow */
            }}
          />
        </div>
      </div>
    </div>
  );
}

function ActionButton({
  icon,
  label,
  variant,
  onClick,
}: {
  icon?: React.ReactNode;
  label: string;
  variant: "outline" | "primary" | "danger";
  onClick?: () => void;
}) {
  const styles: Record<string, React.CSSProperties> = {
    outline: {
      border: "1px solid var(--border-default)",
      background: "var(--bg-surface)",
      color: "var(--text-secondary)",
    },
    primary: {
      border: "none",
      background: "var(--critical)",
      color: "#fff",
      fontWeight: 600,
    },
    danger: {
      border: "1px solid var(--warning)",
      background: "transparent",
      color: "var(--warning)",
    },
  };

  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 16px",
        borderRadius: 6,
        fontSize: 13,
        cursor: "pointer",
        transition: "opacity 0.2s",
        ...styles[variant],
      }}
    >
      {icon}
      {label}
    </button>
  );
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
