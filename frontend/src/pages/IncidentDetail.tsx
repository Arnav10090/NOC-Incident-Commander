// ABOUTME: Incident investigation screen — 3-panel layout with floating AI Copilot overlay.
// ABOUTME: Composes CandidatePanel, TopologySubgraph, SignalBreakdown, Timeline, ActionBar, and CopilotPanel.

import { useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle, AlertTriangle, XCircle, Clock, Sparkles } from "lucide-react";
import { useIncidentDetail } from "../hooks/useIncident";
import { relativeTime } from "../lib/utils";
import CandidatePanel from "../components/incident/CandidatePanel";
import SignalBreakdown from "../components/incident/SignalBreakdown";
import IncidentTimeline from "../components/incident/IncidentTimeline";
import ActionBar from "../components/incident/ActionBar";
import TopologySubgraph from "../components/incident/TopologySubgraph";
import CopilotPanel from "../components/copilot/CopilotPanel";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { KpiCard, ConfidenceGaugeKpi } from "../components/ui/kpi-card";
import type { IncidentStatus } from "../types/incident";
import type { ChatMessage } from "../types/copilot";

function statusConfig(status: IncidentStatus) {
  const map: Record<string, { variant: "info" | "warning" | "success" | "critical"; icon: React.ReactNode; label: string }> = {
    investigating: { variant: "info", icon: <Clock size={12} />, label: "ANALYZING" },
    awaiting_approval: { variant: "warning", icon: <Clock size={12} />, label: "AWAITING APPROVAL" },
    escalated: { variant: "warning", icon: <AlertTriangle size={12} />, label: "ESCALATED" },
    approved: { variant: "success", icon: <CheckCircle size={12} />, label: "APPROVED" },
    rejected: { variant: "critical", icon: <XCircle size={12} />, label: "REJECTED" },
  };
  return map[status] || map.investigating;
}

function confColor(c: number): string {
  if (c >= 0.7) return "var(--success)";
  if (c >= 0.4) return "var(--warning)";
  return "var(--critical)";
}

export default function IncidentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { incident, setIncident, timeline, subgraph, loading, error, refetchSubgraph, refetchTimeline } = useIncidentDetail(id);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotMinimized, setCopilotMinimized] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const handleSelectCandidate = useCallback(
    (deviceId: string) => {
      setSelectedCandidateId(deviceId);
      refetchSubgraph(deviceId);
    },
    [refetchSubgraph]
  );

  const selectedCandidate =
    incident?.candidates.find((c) => c.device_id === selectedCandidateId) ||
    incident?.top_candidate ||
    null;

  if (!selectedCandidateId && incident?.top_candidate) {
    setSelectedCandidateId(incident.top_candidate.device_id);
  }

  if (loading) {
    return (
      <div className="h-screen flex flex-col gap-3 p-4 bg-[var(--bg-deepest)]">
        <div className="h-16 bg-[var(--bg-base)] rounded-lg border border-[var(--border-default)] animate-pulse" />
        <div className="h-[72px] bg-[var(--bg-base)] rounded-lg border border-[var(--border-default)] animate-pulse" />
        <div className="flex-1 flex gap-3">
          <div className="w-[320px] bg-[var(--bg-base)] rounded-lg border border-[var(--border-default)] animate-pulse" />
          <div className="flex-1 bg-[var(--bg-base)] rounded-lg border border-[var(--border-default)] animate-pulse" />
          <div className="w-[360px] bg-[var(--bg-base)] rounded-lg border border-[var(--border-default)] animate-pulse" />
        </div>
        <div className="h-24 bg-[var(--bg-base)] rounded-lg border border-[var(--border-default)] animate-pulse" />
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div className="h-screen flex items-center justify-center flex-col gap-5 text-[var(--text-muted)]">
        <div className="text-base">{error || "Incident not found"}</div>
        <Button variant="ghost" onClick={() => navigate("/incidents")}>
          Back to Incidents
        </Button>
      </div>
    );
  }

  const st = statusConfig(incident.status);
  const topConf = incident.top_candidate?.confidence ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`h-screen flex flex-col gap-3 p-4 bg-[var(--bg-deepest)] overflow-hidden ${
        incident.status === "approved" || incident.status === "rejected" ? "opacity-90" : ""
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-5 h-16 bg-[var(--bg-base)] border border-[var(--border-default)] rounded-lg shrink-0">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate("/incidents")}
            data-testid="back-btn"
            className="bg-transparent border-none text-[var(--text-muted)] cursor-pointer p-1.5 flex items-center hover:text-[var(--text-primary)] transition-colors rounded-md hover:bg-[var(--bg-surface)]"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="w-px h-6 bg-[var(--border-default)]" />
          <span className="font-mono text-lg font-semibold text-[var(--text-primary)]">
            INC-{incident.id.slice(0, 8)}
          </span>
          <Badge variant={st.variant} icon={st.icon}>{st.label}</Badge>
        </div>
        <button
          onClick={() => {
            if (copilotMinimized) {
              setCopilotMinimized(false);
              setCopilotOpen(true);
            } else {
              setCopilotOpen(!copilotOpen);
            }
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 20px",
            margin: "0 4px",
            borderRadius: 12,
            border: copilotOpen
              ? "1px solid var(--ai)"
              : "1px solid var(--border-default)",
            background: copilotOpen
              ? "var(--ai-muted)"
              : "var(--bg-surface)",
            color: copilotOpen ? "var(--ai)" : "var(--text-secondary)",
            cursor: "pointer",
            fontSize: 14,
            fontWeight: 600,
            transition: "all 0.2s",
            letterSpacing: "0.01em",
          }}
          onMouseEnter={(e) => {
            if (!copilotOpen) {
              e.currentTarget.style.borderColor = "var(--ai)";
              e.currentTarget.style.color = "var(--ai)";
              e.currentTarget.style.background = "var(--ai-muted)";
            }
          }}
          onMouseLeave={(e) => {
            if (!copilotOpen) {
              e.currentTarget.style.borderColor = "var(--border-default)";
              e.currentTarget.style.color = "var(--text-secondary)";
              e.currentTarget.style.background = "var(--bg-surface)";
            }
          }}
        >
          <Sparkles size={16} />
          AI Copilot
          {chatMessages.length > 0 && (
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: "50%",
                background: "var(--ai)",
                color: "#fff",
                fontSize: 10,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {chatMessages.length}
            </span>
          )}
        </button>
      </div>

      {/* KPI strip */}
      <div className="flex gap-px bg-[var(--border-default)] rounded-lg overflow-hidden shrink-0">
        <KpiCard label="Active Alarms" value={incident.alarm_count} className="py-3.5" />
        <KpiCard label="Affected Devices" value={incident.affected_device_count} className="py-3.5" />
        <KpiCard label="Top Score" value={incident.top_candidate?.score.toFixed(4) || "—"} className="py-3.5" />
        {topConf > 0 ? (
          <ConfidenceGaugeKpi label="Confidence" value={topConf} className="py-3.5" />
        ) : (
          <KpiCard label="Confidence" value="—" className="py-3.5" />
        )}
        <KpiCard
          label="Storm Duration"
          value={relativeTime(incident.created_at).replace(" ago", "")}
          sub={`since ${new Date(incident.created_at).toLocaleTimeString("en-US", { hour12: false })} UTC`}
          className="py-3.5"
        />
      </div>

      {/* Status banners */}
      {incident.status === "approved" && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="flex items-center gap-2.5 px-5 py-3 bg-[var(--success-muted)] border border-[var(--success)] rounded-lg text-[var(--success)] text-[13px] font-medium shrink-0"
        >
          <CheckCircle size={16} /> Root cause approved — {incident.top_candidate?.device_name}
        </motion.div>
      )}
      {incident.status === "rejected" && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="flex items-center gap-2.5 px-5 py-3 bg-[var(--critical-muted)] border border-[var(--critical)] rounded-lg text-[var(--critical)] text-[13px] font-medium shrink-0"
        >
          <XCircle size={16} /> Analysis rejected
        </motion.div>
      )}

      {/* Three-column layout — copilot is now a floating overlay, not inline */}
      <div className="flex-1 flex gap-3 min-h-0">
        <CandidatePanel
          candidates={incident.candidates}
          selectedId={selectedCandidateId}
          onSelect={handleSelectCandidate}
        />
        <TopologySubgraph
          topology={subgraph}
          selectedCandidateId={selectedCandidateId}
          alarmingDeviceIds={new Set(incident.candidates.filter(c => c.signals.direct_evidence > 0).map(c => c.device_id))}
        />
        <SignalBreakdown candidate={selectedCandidate} />
      </div>

      {/* Bottom: Timeline + Action Bar */}
      <div className="flex gap-3 shrink-0">
        <IncidentTimeline events={timeline} />
        <ActionBar
          incident={incident}
          onUpdate={setIncident}
          onTimelineRefresh={refetchTimeline}
        />
      </div>

      {/* Floating copilot overlay — always mounted to preserve state */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 40,
          pointerEvents: "none",
          opacity: copilotOpen && !copilotMinimized ? 1 : 0,
          transform: copilotOpen && !copilotMinimized ? "translateX(0)" : "translateX(40px)",
          transition: "opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1), transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)",
          visibility: copilotOpen && !copilotMinimized ? "visible" : "hidden",
        }}
      >
        <div style={{ pointerEvents: copilotOpen && !copilotMinimized ? "auto" : "none", height: "100%" }}>
          <CopilotPanel
            incident={incident}
            onClose={() => {
              setCopilotOpen(false);
              setCopilotMinimized(false);
            }}
            onMinimize={() => setCopilotMinimized(true)}
            chatMessages={chatMessages}
            onChatMessagesChange={setChatMessages}
          />
        </div>
      </div>

      {/* Minimized pill */}
      {copilotMinimized && (
        <button
          onClick={() => setCopilotMinimized(false)}
          style={{
            position: "fixed",
            bottom: 20,
            right: 20,
            zIndex: 45,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: 24,
            border: "1px solid var(--ai)",
            background: "rgba(17, 24, 39, 0.9)",
            backdropFilter: "blur(16px)",
            color: "var(--ai)",
            cursor: "pointer",
            fontSize: 13,
            fontWeight: 600,
            boxShadow: "0 4px 20px rgba(0,0,0,0.5), 0 0 0 1px rgba(167,139,250,0.15)",
            animation: "slideInRight 0.2s ease-out",
            transition: "transform 0.15s",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.05)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
        >
          <Sparkles size={15} />
          AI Copilot
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--ai)",
              animation: "pulse 2s ease-in-out infinite",
            }}
          />
        </button>
      )}
    </motion.div>
  );
}
