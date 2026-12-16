// ABOUTME: AI Copilot slide-out panel that orchestrates all copilot sub-sections.
// ABOUTME: Fetches explanation, severity, ticket, and runbooks on mount, hosts chat at bottom.

import { useState, useEffect, useCallback } from "react";
import { X, Sparkles } from "lucide-react";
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
}

export default function CopilotPanel({ incident, onClose }: CopilotPanelProps) {
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [severity, setSeverity] = useState<SeverityAssessment | null>(null);
  const [ticket, setTicket] = useState<TicketDraft | null>(null);
  const [runbooks, setRunbooks] = useState<RunbookMatch[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [loadingExplanation, setLoadingExplanation] = useState(true);
  const [loadingSeverity, setLoadingSeverity] = useState(true);
  const [loadingTicket, setLoadingTicket] = useState(true);
  const [loadingRunbooks, setLoadingRunbooks] = useState(true);

  const topCandidate = incident.top_candidate ?? incident.candidates[0] ?? null;
  const deviceType = topCandidate?.device_type ?? "switch";
  const faultType = "link_down";

  const fetchAll = useCallback(async () => {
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
  }, [incident.id, deviceType, faultType]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return (
    <div
      style={{
        width: 440,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-surface)",
        borderLeft: "1px solid var(--ai)",
        animation: "slideInRight 0.25s ease-out",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "14px 16px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
          flexShrink: 0,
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
            <Sparkles size={18} style={{ color: "var(--ai)" }} />
            <span style={{ fontSize: 16, fontWeight: 600 }}>AI Copilot</span>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--text-muted)",
              padding: 4,
              display: "flex",
            }}
          >
            <X size={18} />
          </button>
        </div>
        <span
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
          }}
        >
          AI-generated content — verify before acting
        </span>
      </div>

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

      <CopilotChat
        incidentId={incident.id}
        messages={chatMessages}
        onMessagesChange={setChatMessages}
      />
    </div>
  );
}
