// ABOUTME: Incident review page — fixed-viewport 3-column layout with floating AI Copilot overlay.
// ABOUTME: Header + KPI strip top, then Candidates | Topology | Signal breakdown, Timeline bottom.

import { useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft, CheckCircle, AlertTriangle, XCircle, Clock, Sparkles,
  Bell, Users, GitFork, Timer, Info,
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
  const [timelineOpen, setTimelineOpen] = useState(false);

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
      <div style={{ height: "100dvh", display: "flex", flexDirection: "column", gap: 12, padding: 16, background: "var(--bg-deepest)" }}>
        <div className="h-[48px] shrink-0 rounded-xl bg-[var(--bg-surface)] animate-pulse" />
        <div className="h-[52px] shrink-0 rounded-xl bg-[var(--bg-surface)] animate-pulse" />
        <div style={{ flex: 1, display: "flex", gap: 12, minHeight: 0 }}>
          <div className="rounded-xl bg-[var(--bg-surface)] animate-pulse" style={{ width: 300, flexShrink: 0 }} />
          <div className="rounded-xl bg-[var(--bg-surface)] animate-pulse" style={{ flex: 1 }} />
          <div className="rounded-xl bg-[var(--bg-surface)] animate-pulse" style={{ width: 340, flexShrink: 0 }} />
        </div>
        <div className="h-[56px] shrink-0 rounded-xl bg-[var(--bg-surface)] animate-pulse" />
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div style={{ height: "100dvh" }} className="flex items-center justify-center flex-col gap-5 text-[var(--text-muted)]">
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
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      style={{
        height: "100dvh",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        background: "var(--bg-deepest)",
      }}
    >
      {/* ── Row 1: Header (~52px) ── */}
      <div style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--info)]">Network Incident</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 2 }}>
              <h1 className="text-[18px] font-bold text-[var(--text-primary)] leading-tight">Incident review</h1>
              <span className="font-mono text-[11px] rounded-md bg-[var(--bg-overlay)] text-[var(--text-secondary)] border border-[var(--border-default)]/40 px-2.5 py-0.5">
                INC-{incident.id.slice(0, 8)}
              </span>
              <Badge variant={st.variant} icon={st.icon}>{st.label}</Badge>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <Button variant="ghost" size="sm" className="gap-1.5 text-[12px]" onClick={() => setTimelineOpen(true)}>
            <Clock size={13} /> Timeline
          </Button>
          <Button variant="ghost" size="sm" className="gap-1.5 text-[12px]" onClick={() => navigate("/incidents")}>
            <ArrowLeft size={13} /> All incidents
          </Button>
          <div className="relative group">
            <Button
              variant="ghost-ai"
              size="sm"
              className="gap-1.5 rounded-lg font-semibold text-[12px]"
              onClick={() => {
                if (copilotMinimized) { setCopilotMinimized(false); setCopilotOpen(true); }
                else { setCopilotOpen(!copilotOpen); }
              }}
            >
              <Sparkles size={13} /> Copilot
              {copilotMinimized && <span className="w-1.5 h-1.5 rounded-full bg-[var(--ai)]" style={{ animation: "pulse 2s ease-in-out infinite" }} />}
              {chatMessages.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-[var(--ai)] text-white text-[9px] font-bold flex items-center justify-center">
                  {chatMessages.length}
                </span>
              )}
              <Info size={12} className="text-[var(--text-muted)] ml-0.5" />
            </Button>
            <div className="absolute right-0 top-full mt-1 px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/40 text-[10px] text-[var(--text-muted)] whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-10" style={{ boxShadow: "0 4px 12px rgba(0,0,0,0.3)" }}>
              AI recommendations are decision support. Final approval rests with the incident commander.
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 2: KPI strip (~56px) ── */}
      <div style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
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
              title={kpi.sub}
              className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)]/25"
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", whiteSpace: "nowrap" }}
            >
              <div style={{ width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: kpi.bg }}>
                <Icon size={14} style={{ color: kpi.color }} />
              </div>
              <div style={{ minWidth: 0, display: "flex", alignItems: "baseline", justifyContent: "space-between", flex: 1, gap: 8 }}>
                <span className="text-[13px] text-[var(--text-muted)] font-semibold">{kpi.label}</span>
                <div style={{ display: "flex", alignItems: "baseline", gap: 4, flexShrink: 0 }}>
                  <span className="font-mono text-[20px] font-bold text-[var(--text-primary)] tabular-nums leading-none">{kpi.value}</span>
                  {kpi.suffix && <span className="text-[12px] text-[var(--text-muted)]">{kpi.suffix}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Row 3: Workspace (flex: 1, 3-column grid) ── */}
      <div style={{
        flex: 1,
        minHeight: 0,
        display: "grid",
        gridTemplateColumns: "240px minmax(0,1fr) 340px",
        gap: 12,
      }}>
        {/* Left: Candidates */}
        <div style={{ minHeight: 0, minWidth: 0 }}>
          <CandidatePanel
            candidates={incident.candidates}
            selectedId={selectedCandidateId}
            onSelect={handleSelectCandidate}
            className="h-full"
            incidentStatus={incident.status}
          />
        </div>

        {/* Center: Topology */}
        <div style={{ minHeight: 0, minWidth: 0 }}>
          <TopologySubgraph
            topology={subgraph}
            selectedCandidateId={selectedCandidateId}
            alarmingDeviceIds={alarmingIds}
            alarmingCount={alarmingCount}
            healthyCount={healthyCount}
            linkCount={topoLinkCount}
          />
        </div>

        {/* Right: Evidence + Actions */}
        <div style={{ minHeight: 0, minWidth: 0 }}>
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
        </div>
      </div>


      {/* ── Timeline popup ── */}
      {timelineOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.6)",
            backdropFilter: "blur(4px)",
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setTimelineOpen(false); }}
        >
          <div
            className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)]/30"
            style={{ width: "min(900px, 90vw)", padding: 24, position: "relative" }}
          >
            <button
              onClick={() => setTimelineOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              style={{ position: "absolute", top: 16, right: 16, background: "none", border: "none", cursor: "pointer" }}
            >
              <XCircle size={18} />
            </button>
            <IncidentTimeline events={timeline} />
          </div>
        </div>
      )}

      {/* ── Floating copilot overlay ── */}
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
            onClose={() => { setCopilotOpen(false); setCopilotMinimized(false); }}
            onMinimize={() => setCopilotMinimized(true)}
            chatMessages={chatMessages}
            onChatMessagesChange={setChatMessages}
          />
        </div>
      </div>
    </motion.div>
  );
}
