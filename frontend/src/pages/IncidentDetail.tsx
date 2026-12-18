// ABOUTME: Incident review page — vertical scrollable layout with floating AI Copilot overlay.
// ABOUTME: Header → KPI cards → Candidates → Topology → Explanation + Actions → Timeline → Footer.

import { useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft, CheckCircle, AlertTriangle, XCircle, Clock, Sparkles,
  Bell, Users, GitFork, Timer,
} from "lucide-react";
import { useIncidentDetail } from "../hooks/useIncident";
import { relativeTime } from "../lib/utils";
import CandidatePanel from "../components/incident/CandidatePanel";
import ExplanationPanel from "../components/incident/ExplanationPanel";
import IncidentTimeline from "../components/incident/IncidentTimeline";
import TopologySubgraph from "../components/incident/TopologySubgraph";
import CopilotPanel from "../components/copilot/CopilotPanel";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import type { IncidentStatus } from "../types/incident";
import type { ChatMessage } from "../types/copilot";

function statusConfig(status: IncidentStatus) {
  const map: Record<string, { variant: "info" | "warning" | "success" | "critical"; icon: React.ReactNode; label: string }> = {
    investigating: { variant: "info", icon: <Clock size={12} />, label: "Analyzing" },
    awaiting_approval: { variant: "warning", icon: <Clock size={12} />, label: "Awaiting approval" },
    escalated: { variant: "warning", icon: <AlertTriangle size={12} />, label: "Escalated" },
    approved: { variant: "success", icon: <CheckCircle size={12} />, label: "Approved" },
    rejected: { variant: "critical", icon: <XCircle size={12} />, label: "Rejected" },
  };
  return map[status] || map.investigating;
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
    [refetchSubgraph],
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
      <div className="min-h-screen flex flex-col gap-4 py-6 px-6" style={{ background: "var(--bg-deepest)" }}>
        <div className="h-28 rounded-lg bg-[var(--bg-surface)] animate-pulse" />
        <div className="h-20 rounded-lg bg-[var(--bg-surface)] animate-pulse" />
        <div className="flex flex-col min-[1200px]:flex-row gap-4 flex-1">
          <div className="h-[400px] min-[1200px]:w-[380px] min-[1200px]:shrink-0 rounded-lg bg-[var(--bg-surface)] animate-pulse" />
          <div className="flex-1 flex flex-col gap-4">
            <div className="h-[300px] rounded-lg bg-[var(--bg-surface)] animate-pulse" />
            <div className="h-[200px] rounded-lg bg-[var(--bg-surface)] animate-pulse" />
          </div>
        </div>
        <div className="h-28 rounded-lg bg-[var(--bg-surface)] animate-pulse" />
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div className="h-screen flex items-center justify-center flex-col gap-5 text-[var(--text-muted)]">
        <div className="text-base">{error || "Incident not found"}</div>
        <Button variant="ghost" onClick={() => navigate("/incidents")}>← Back to Incidents</Button>
      </div>
    );
  }

  const st = statusConfig(incident.status);
  const topName = incident.top_candidate?.device_name;
  const topoDeviceCount = subgraph?.devices.length ?? 0;
  const topoLinkCount = subgraph?.links.length ?? 0;
  const alarmingIds = new Set(incident.candidates.filter((c) => c.signals.direct_evidence > 0).map((c) => c.device_id));
  const alarmingCount = subgraph ? subgraph.devices.filter((d) => alarmingIds.has(d.id)).length : 0;
  const healthyCount = topoDeviceCount - alarmingCount;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen flex flex-col gap-5 py-6 px-6 overflow-y-auto"
      style={{
        background: "var(--bg-deepest)",
        opacity: incident.status === "approved" || incident.status === "rejected" ? 0.9 : 1,
      }}
    >
      {/* Header */}
      <div>
        <div className="flex flex-col min-[900px]:flex-row min-[900px]:items-start min-[900px]:justify-between gap-4">
          <div>
            <div className="text-[13px] font-bold uppercase tracking-[0.14em] text-[var(--info)] mb-2">Network Incident</div>
            <div className="flex items-center gap-4 flex-wrap">
              <h1 className="text-[22px] font-bold text-[var(--text-primary)] leading-tight">Incident review</h1>
              <span className="font-mono text-[13px] rounded-md bg-[var(--bg-overlay)] text-[var(--text-secondary)] border border-[var(--border-default)]/40" style={{ padding: '8px 16px' }}>
                INC-{incident.id.slice(0, 8)}
              </span>
              <Badge variant={st.variant} icon={st.icon}>{st.label}</Badge>
            </div>
            <p className="text-[13px] text-[var(--text-muted)] mt-2">
              Review the root-cause analysis and evidence before making a decision.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Button variant="ghost" size="sm" className="gap-2" style={{ padding: '10px 20px' }} onClick={() => navigate("/incidents")}>
              <ArrowLeft size={14} /> All incidents
            </Button>
            <Button
              variant="ghost-ai"
              size="sm"
              className="gap-2 rounded-lg font-semibold"
              style={{ padding: '10px 20px' }}
              onClick={() => {
                if (copilotMinimized) {
                  setCopilotMinimized(false);
                  setCopilotOpen(true);
                } else {
                  setCopilotOpen(!copilotOpen);
                }
              }}
            >
              <Sparkles size={14} /> Copilot
              {copilotMinimized && (
                <span className="w-2 h-2 rounded-full bg-[var(--ai)]" style={{ animation: "pulse 2s ease-in-out infinite" }} />
              )}
              {chatMessages.length > 0 && (
                <span className="w-[18px] h-[18px] rounded-full bg-[var(--ai)] text-white text-[10px] font-bold flex items-center justify-center">
                  {chatMessages.length}
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 min-[500px]:grid-cols-2 min-[1000px]:grid-cols-4 gap-4">
        {[
          { icon: Bell, color: "var(--critical)", bg: "var(--critical-muted)", label: "Alarms in storm", value: String(incident.alarm_count).padStart(2, "0"), suffix: null, sub: "Correlated alarm events" },
          { icon: Users, color: "var(--warning)", bg: "var(--warning-muted)", label: "Affected devices", value: String(incident.affected_device_count).padStart(2, "0"), suffix: null, sub: "Devices reporting alarms" },
          { icon: GitFork, color: "var(--info)", bg: "var(--info-muted)", label: "Topology scope", value: String(topoDeviceCount), suffix: "devices", sub: "Devices in incident subgraph" },
          { icon: Timer, color: "var(--success)", bg: "var(--success-muted)", label: "Incident duration", value: relativeTime(incident.created_at).replace(" ago", ""), suffix: "active", sub: `Since ${new Date(incident.created_at).toLocaleTimeString("en-US", { hour12: false })} UTC` },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              style={{ padding: "20px 24px", display: "flex", alignItems: "center", gap: 16 }}
              className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)]/25"
            >
              <div
                style={{ width: 40, height: 40, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: kpi.bg }}
              >
                <Icon size={18} style={{ color: kpi.color }} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="text-[11px] text-[var(--text-muted)] font-medium" style={{ marginBottom: 4 }}>{kpi.label}</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span className="font-mono text-[28px] font-bold text-[var(--text-primary)] tabular-nums leading-none">{kpi.value}</span>
                  {kpi.suffix && <span className="text-[13px] text-[var(--text-muted)]">{kpi.suffix}</span>}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]" style={{ marginTop: 8 }}>{kpi.sub}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Status banners */}
      {incident.status === "approved" && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="flex items-center gap-2.5 px-5 py-3 bg-[var(--success-muted)] rounded-lg text-[var(--success)] text-[13px] font-medium"
        >
          <CheckCircle size={16} /> Root cause approved — {topName}
        </motion.div>
      )}
      {incident.status === "rejected" && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="flex items-center gap-2.5 px-5 py-3 bg-[var(--critical-muted)] rounded-lg text-[var(--critical)] text-[13px] font-medium"
        >
          <XCircle size={16} /> Analysis rejected
        </motion.div>
      )}

      {/* Candidates */}
      <CandidatePanel
        candidates={incident.candidates}
        selectedId={selectedCandidateId}
        onSelect={handleSelectCandidate}
        className="max-h-[700px]"
      />

      {/* Topology */}
      <div style={{ height: 480 }}>
        <TopologySubgraph
          topology={subgraph}
          selectedCandidateId={selectedCandidateId}
          alarmingDeviceIds={alarmingIds}
          alarmingCount={alarmingCount}
          healthyCount={healthyCount}
          linkCount={topoLinkCount}
        />
      </div>

      {/* Explanation + Confidence + Actions */}
      <ExplanationPanel
        candidate={selectedCandidate}
        totalCandidates={incident.candidates.length}
        topConfidence={incident.top_candidate?.confidence}
        incident={incident}
        onUpdate={setIncident}
        onTimelineRefresh={refetchTimeline}
        topCandidateName={topName}
        alarmingDeviceCount={incident.affected_device_count}
      />

      {/* Timeline */}
      <IncidentTimeline events={timeline} />

      {/* Footer */}
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1 pb-2">
        <span>AI recommendations are decision support. Final approval rests with the incident commander.</span>
        <span>Updated moments ago</span>
      </div>

      {/* Floating copilot overlay */}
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
    </motion.div>
  );
}
