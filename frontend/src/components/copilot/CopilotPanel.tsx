// ABOUTME: Draggable floating AI Copilot overlay panel positioned on right 1/3 of screen.
// ABOUTME: Fetches explanation, severity, ticket, and runbooks on mount, hosts chat overlay.

import { useState, useEffect, useCallback, useRef } from "react";
import { X, Sparkles, GripHorizontal } from "lucide-react";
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
  chatMessages: ChatMessage[];
  onChatMessagesChange: (messages: ChatMessage[]) => void;
}

export default function CopilotPanel({
  incident,
  onClose,
  chatMessages,
  onChatMessagesChange,
}: CopilotPanelProps) {
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [severity, setSeverity] = useState<SeverityAssessment | null>(null);
  const [ticket, setTicket] = useState<TicketDraft | null>(null);
  const [runbooks, setRunbooks] = useState<RunbookMatch[]>([]);

  const [loadingExplanation, setLoadingExplanation] = useState(false);
  const [loadingSeverity, setLoadingSeverity] = useState(false);
  const [loadingTicket, setLoadingTicket] = useState(false);
  const [loadingRunbooks, setLoadingRunbooks] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  const [activeTab, setActiveTab] = useState<"insights" | "chat">("insights");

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

    copilotApi
      .explain(incident.id)
      .then((data) => setExplanation(data))
      .catch(() => setExplanation(null))
      .finally(() => setLoadingExplanation(false));

    copilotApi
      .severity(incident.id)
      .then((data) => setSeverity(data))
      .catch(() => setSeverity(null))
      .finally(() => setLoadingSeverity(false));

    copilotApi
      .ticket(incident.id)
      .then((data) => setTicket(data))
      .catch(() => setTicket(null))
      .finally(() => setLoadingTicket(false));

    copilotApi
      .runbooks(deviceType, faultType)
      .then((data) => setRunbooks(data))
      .catch(() => setRunbooks([]))
      .finally(() => setLoadingRunbooks(false));
  }, [incident.id, deviceType, faultType, hasFetched]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  function handleDragStart(e: React.MouseEvent) {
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

  const posStyle: React.CSSProperties = pos
    ? { position: "fixed", left: pos.x, top: pos.y, right: "auto", bottom: "auto", height: pos.h }
    : { position: "fixed", right: 16, top: 16, bottom: 16 };

  return (
    <div
      ref={panelRef}
      style={{
        width: "min(480px, 33vw)",
        minWidth: 400,
        display: "flex",
        flexDirection: "column",
        background: "rgba(17, 24, 39, 0.82)",
        backdropFilter: "blur(20px) saturate(1.4)",
        WebkitBackdropFilter: "blur(20px) saturate(1.4)",
        border: "1px solid rgba(167, 139, 250, 0.15)",
        borderLeft: "2px solid var(--ai)",
        borderRadius: 16,
        boxShadow: "0 8px 40px rgba(0,0,0,0.6), 0 0 0 1px rgba(167,139,250,0.08), inset 0 1px 0 rgba(255,255,255,0.03)",
        animation: "slideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        overflow: "hidden",
        zIndex: 50,
        ...posStyle,
      }}
    >
      {/* Drag handle + header */}
      <div
        style={{
          padding: "12px 16px 10px",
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
            cursor: "grab",
            padding: "2px 0 8px",
          }}
        >
          <GripHorizontal size={16} style={{ color: "var(--text-muted)", opacity: 0.5 }} />
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: "var(--ai-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkles size={16} style={{ color: "var(--ai)" }} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                AI Copilot
              </div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>
                AI-generated content — verify before acting
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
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
              e.currentTarget.style.background = "var(--critical-muted)";
              e.currentTarget.style.color = "var(--critical)";
              e.currentTarget.style.borderColor = "var(--critical)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--bg-overlay)";
              e.currentTarget.style.color = "var(--text-muted)";
              e.currentTarget.style.borderColor = "var(--border-default)";
            }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Tab switcher */}
        <div
          style={{
            display: "flex",
            gap: 2,
            marginTop: 12,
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
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            minHeight: 0,
          }}
        >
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
