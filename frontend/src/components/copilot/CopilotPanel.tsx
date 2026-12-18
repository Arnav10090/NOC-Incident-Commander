// ABOUTME: Draggable floating AI Copilot overlay with minimize/maximize and visual insights.
// ABOUTME: Fetches copilot data once, caches results, provides tabbed insights + chat interface.

import { useState, useEffect, useCallback, useRef } from "react";
import { X, Sparkles, GripHorizontal, Minimize2, Maximize2 } from "lucide-react";
import type { Incident } from "../../types/incident";
import type {
  Explanation,
  SeverityAssessment,
  TicketDraft,
  RunbookMatch,
  ChatMessage,
} from "../../types/copilot";
import { copilotApi } from "../../lib/api";
import ExplanationSection from "./ExplanationSection";
import SeveritySection from "./SeveritySection";
import TicketDraftSection from "./TicketDraftSection";
import RunbookSection from "./RunbookSection";
import CopilotChat from "./CopilotChat";

interface CopilotPanelProps {
  incident: Incident;
  onClose: () => void;
  onMinimize: () => void;
  chatMessages: ChatMessage[];
  onChatMessagesChange: (messages: ChatMessage[]) => void;
}

export default function CopilotPanel({
  incident,
  onClose,
  onMinimize,
  chatMessages,
  onChatMessagesChange,
}: CopilotPanelProps) {
  const cacheKey = `copilot_${incident.id}`;

  function loadCache(): { explanation: Explanation | null; severity: SeverityAssessment | null; ticket: TicketDraft | null; runbooks: RunbookMatch[] } | null {
    try {
      const raw = sessionStorage.getItem(cacheKey);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function saveCache(data: { explanation: Explanation | null; severity: SeverityAssessment | null; ticket: TicketDraft | null; runbooks: RunbookMatch[] }) {
    try { sessionStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* */ }
  }

  const cached = loadCache();
  const [explanation, setExplanation] = useState<Explanation | null>(cached?.explanation ?? null);
  const [severity, setSeverity] = useState<SeverityAssessment | null>(cached?.severity ?? null);
  const [ticket, setTicket] = useState<TicketDraft | null>(cached?.ticket ?? null);
  const [runbooks, setRunbooks] = useState<RunbookMatch[]>(cached?.runbooks ?? []);

  const [loadingExplanation, setLoadingExplanation] = useState(false);
  const [loadingSeverity, setLoadingSeverity] = useState(false);
  const [loadingTicket, setLoadingTicket] = useState(false);
  const [loadingRunbooks, setLoadingRunbooks] = useState(false);
  const [hasFetched, setHasFetched] = useState(!!cached);

  const [activeTab, setActiveTab] = useState<"insights" | "chat">("insights");
  const [isMaximized, setIsMaximized] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; h: number } | null>(null);

  const topCandidate = incident.top_candidate ?? incident.candidates[0] ?? null;
  const deviceType = topCandidate?.device_type ?? "switch";
  const faultType = "link_down";

  const fetchAll = useCallback(async () => {
    if (hasFetched) return;
    setHasFetched(true);
    setLoadingExplanation(true);
    setLoadingSeverity(true);
    setLoadingTicket(true);
    setLoadingRunbooks(true);

    const results: { explanation: Explanation | null; severity: SeverityAssessment | null; ticket: TicketDraft | null; runbooks: RunbookMatch[] } = {
      explanation: null, severity: null, ticket: null, runbooks: [],
    };

    copilotApi
      .explain(incident.id)
      .then((data) => { setExplanation(data); results.explanation = data; })
      .catch(() => setExplanation(null))
      .finally(() => { setLoadingExplanation(false); saveCache(results); });

    copilotApi
      .severity(incident.id)
      .then((data) => { setSeverity(data); results.severity = data; })
      .catch(() => setSeverity(null))
      .finally(() => { setLoadingSeverity(false); saveCache(results); });

    copilotApi
      .ticket(incident.id)
      .then((data) => { setTicket(data); results.ticket = data; })
      .catch(() => setTicket(null))
      .finally(() => { setLoadingTicket(false); saveCache(results); });

    copilotApi
      .runbooks(deviceType, faultType)
      .then((data) => { setRunbooks(data); results.runbooks = data; })
      .catch(() => setRunbooks([]))
      .finally(() => { setLoadingRunbooks(false); saveCache(results); });
  }, [incident.id, deviceType, faultType, hasFetched]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  function handleDragStart(e: React.MouseEvent) {
    if (isMaximized) return;
    if (!panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos?.x ?? rect.left,
      origY: pos?.y ?? rect.top,
    };
    if (!pos) {
      setPos({ x: rect.left, y: rect.top, h: rect.height });
    }
    document.addEventListener("mousemove", handleDragMove);
    document.addEventListener("mouseup", handleDragEnd);
  }

  function handleDragMove(e: MouseEvent) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPos((prev) => ({
      x: dragRef.current!.origX + dx,
      y: dragRef.current!.origY + dy,
      h: prev?.h ?? 0,
    }));
  }

  function handleDragEnd() {
    dragRef.current = null;
    document.removeEventListener("mousemove", handleDragMove);
    document.removeEventListener("mouseup", handleDragEnd);
  }

  function toggleMaximize() {
    setIsMaximized(!isMaximized);
    setPos(null);
  }

  const posStyle: React.CSSProperties = isMaximized
    ? { position: "fixed", inset: 0, width: "100%", height: "100%", borderRadius: 0, border: "none" }
    : pos
      ? { position: "fixed", left: pos.x, top: pos.y, right: "auto", bottom: "auto", height: pos.h }
      : { position: "fixed", right: 16, top: 16, bottom: 16 };

  const confidence = topCandidate?.confidence ?? 0;
  const confPct = Math.round(confidence * 100);

  return (
    <div
      ref={panelRef}
      style={{
        width: isMaximized ? "100%" : "min(480px, 33vw)",
        minWidth: isMaximized ? "100%" : 400,
        display: "flex",
        flexDirection: "column",
        background: "rgba(17, 24, 39, 0.85)",
        backdropFilter: "blur(24px) saturate(1.4)",
        WebkitBackdropFilter: "blur(24px) saturate(1.4)",
        border: "1px solid rgba(167, 139, 250, 0.15)",
        borderLeft: "2px solid var(--ai)",
        borderRadius: 16,
        boxShadow: "0 8px 40px rgba(0,0,0,0.6), 0 0 0 1px rgba(167,139,250,0.08), inset 0 1px 0 rgba(255,255,255,0.03)",
        animation: "slideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        overflow: "hidden",
        zIndex: 50,
        transition: "width 0.3s, min-width 0.3s, border-radius 0.3s",
        ...posStyle,
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "10px 16px 10px",
          borderBottom: "1px solid rgba(255,255,255,0.05)",
          background: "linear-gradient(to bottom, rgba(167,139,250,0.08), transparent)",
          flexShrink: 0,
        }}
      >
        <div
          onMouseDown={handleDragStart}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: isMaximized ? "default" : "grab",
            padding: "2px 0 6px",
          }}
        >
          <GripHorizontal size={14} style={{ color: "var(--text-muted)", opacity: 0.4 }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                background: "var(--ai-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkles size={15} style={{ color: "var(--ai)" }} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                AI Copilot
              </div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>
                Verify before acting
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <HeaderBtn
              onClick={onClose}
              title="Close"
              icon={<X size={13} />}
              danger
            />
          </div>
        </div>

        {/* Summary strip */}
        {!loadingExplanation && topCandidate && (
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 10,
              padding: "8px 10px",
              borderRadius: 8,
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.04)",
            }}
          >
            <MiniStat
              label="Confidence"
              value={`${confPct}%`}
              color={confPct >= 70 ? "var(--success)" : confPct >= 40 ? "var(--warning)" : "var(--critical)"}
              bar={confidence}
            />
            <MiniStat
              label="Severity"
              value={severity?.severity ?? "..."}
              color={severity?.severity === "P1" ? "var(--critical)" : severity?.severity === "P2" ? "var(--warning)" : "var(--info)"}
            />
            <MiniStat
              label="Alarms"
              value={String(incident.alarm_count)}
              color="var(--critical)"
            />
            <MiniStat
              label="Devices"
              value={String(incident.affected_device_count)}
              color="var(--info)"
            />
          </div>
        )}

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: 2,
            marginTop: 10,
            padding: 3,
            borderRadius: 10,
            background: "var(--bg-base)",
          }}
        >
          {(["insights", "chat"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1,
                padding: "7px 0",
                borderRadius: 8,
                border: "none",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.2s",
                background: activeTab === tab ? "var(--bg-overlay)" : "transparent",
                color: activeTab === tab ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: activeTab === tab ? "0 1px 3px rgba(0,0,0,0.3)" : "none",
              }}
            >
              {tab === "insights" ? "Insights" : `Chat${chatMessages.length > 0 ? ` (${chatMessages.length})` : ""}`}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {activeTab === "insights" ? (
        <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
          <ExplanationSection
            explanation={explanation}
            candidate={topCandidate}
            loading={loadingExplanation}
          />
          <SeveritySection severity={severity} loading={loadingSeverity} />
          <TicketDraftSection ticket={ticket} loading={loadingTicket} />
          <RunbookSection
            runbooks={runbooks}
            deviceType={deviceType}
            faultType={faultType}
            loading={loadingRunbooks}
          />
        </div>
      ) : (
        <CopilotChat
          incidentId={incident.id}
          messages={chatMessages}
          onMessagesChange={onChatMessagesChange}
        />
      )}
    </div>
  );
}

function HeaderBtn({
  onClick,
  title,
  icon,
  danger,
}: {
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 26,
        height: 26,
        borderRadius: 7,
        background: "var(--bg-overlay)",
        border: "1px solid var(--border-default)",
        cursor: "pointer",
        color: "var(--text-muted)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "all 0.15s",
      }}
      onMouseEnter={(e) => {
        if (danger) {
          e.currentTarget.style.background = "var(--critical-muted)";
          e.currentTarget.style.color = "var(--critical)";
          e.currentTarget.style.borderColor = "var(--critical)";
        } else {
          e.currentTarget.style.background = "var(--ai-muted)";
          e.currentTarget.style.color = "var(--ai)";
          e.currentTarget.style.borderColor = "var(--ai)";
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "var(--bg-overlay)";
        e.currentTarget.style.color = "var(--text-muted)";
        e.currentTarget.style.borderColor = "var(--border-default)";
      }}
    >
      {icon}
    </button>
  );
}

function MiniStat({
  label,
  value,
  color,
  bar,
}: {
  label: string;
  value: string;
  color: string;
  bar?: number;
}) {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
      <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 14,
          fontWeight: 700,
          fontFamily: "'JetBrains Mono', monospace",
          color,
        }}
      >
        {value}
      </div>
      {bar !== undefined && (
        <div style={{ height: 3, borderRadius: 2, background: "var(--bg-overlay)", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${bar * 100}%`,
              borderRadius: 2,
              background: color,
              transition: "width 0.6s ease-out",
            }}
          />
        </div>
      )}
    </div>
  );
}
