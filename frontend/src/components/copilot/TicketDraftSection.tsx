// ABOUTME: Editable ServiceNow ticket draft with inline editing and field-level provenance.
// ABOUTME: Tracks which fields were edited by the engineer vs AI-generated.

import { useState } from "react";
import { ChevronDown, ChevronRight, Copy, Send, X } from "lucide-react";
import type { TicketDraft } from "../../types/copilot";
import AiBorder from "./AiBorder";
import SkeletonBlock from "./SkeletonBlock";

interface TicketDraftSectionProps {
  ticket: TicketDraft | null;
  loading: boolean;
}

function stripToPlainText(text: string): string {
  let cleaned = text;
  // If the entire text looks like JSON, extract the description field
  try {
    const parsed = JSON.parse(cleaned);
    if (typeof parsed === "object" && parsed.description) return parsed.description;
    if (typeof parsed === "object" && parsed.title) return parsed.title;
  } catch { /* not pure JSON */ }
  // Remove code blocks entirely (```json ... ```)
  cleaned = cleaned.replace(/```[\s\S]*?```/g, (match) => {
    const inner = match.replace(/^```\w*\n?/, "").replace(/\n?```$/, "");
    try {
      const parsed = JSON.parse(inner);
      if (typeof parsed === "object" && parsed.description) return parsed.description;
      if (typeof parsed === "object" && parsed.title) return parsed.title;
    } catch { /* not JSON */ }
    return inner;
  });
  // Strip markdown syntax
  cleaned = cleaned.replace(/\*\*\*(.*?)\*\*\*/g, "$1");
  cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, "$1");
  cleaned = cleaned.replace(/\*(.*?)\*/g, "$1");
  cleaned = cleaned.replace(/^#{1,4}\s+/gm, "");
  cleaned = cleaned.replace(/^[>\-*]\s+/gm, "");
  cleaned = cleaned.replace(/`([^`]+)`/g, "$1");
  // Remove table-like lines
  cleaned = cleaned.replace(/^\|.*\|$/gm, "");
  cleaned = cleaned.replace(/^[\s|:-]+$/gm, "");
  // Collapse multiple blank lines
  cleaned = cleaned.replace(/\n{3,}/g, "\n\n");
  return cleaned.trim();
}

const IMPACT_OPTIONS = ["1 - High", "2 - Medium", "3 - Low"];
const URGENCY_OPTIONS = ["1 - High", "2 - Medium", "3 - Low"];

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  borderRadius: 6,
  border: "1px solid var(--border-default)",
  background: "var(--bg-base)",
  color: "var(--text-primary)",
  fontSize: 13,
  fontFamily: "inherit",
  resize: "vertical" as const,
};

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: "0.05em",
  textTransform: "uppercase" as const,
  color: "var(--text-muted)",
  marginBottom: 4,
  display: "flex",
  alignItems: "center",
  gap: 6,
};

function EditedBadge() {
  return (
    <span
      style={{
        fontSize: 10,
        padding: "1px 5px",
        borderRadius: 3,
        background: "var(--ai-muted)",
        color: "var(--ai)",
        fontWeight: 600,
        textTransform: "lowercase",
        letterSpacing: 0,
      }}
    >
      edited
    </span>
  );
}

export default function TicketDraftSection({
  ticket,
  loading,
}: TicketDraftSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [impact, setImpact] = useState("");
  const [urgency, setUrgency] = useState("");
  const [affectedCis, setAffectedCis] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [editedFields, setEditedFields] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  if (ticket && !initialized) {
    setTitle(stripToPlainText(ticket.title));
    setDescription(stripToPlainText(ticket.description));
    setImpact(ticket.impact);
    setUrgency(ticket.urgency);
    setAffectedCis([...ticket.affected_cis]);
    setInitialized(true);
  }

  function markEdited(field: string) {
    setEditedFields((prev) => new Set(prev).add(field));
  }

  function removeCi(ci: string) {
    setAffectedCis((prev) => prev.filter((c) => c !== ci));
    markEdited("affected_cis");
  }

  async function copyToClipboard() {
    const text = [
      `Title: ${title}`,
      `Description: ${description}`,
      `Impact: ${impact}`,
      `Urgency: ${urgency}`,
      `Affected CIs: ${affectedCis.join(", ")}`,
      `Recommended Actions:`,
      ...(ticket?.recommended_actions.map((a) => `  - ${a}`) ?? []),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const selectStyle: React.CSSProperties = {
    ...fieldStyle,
    appearance: "none" as const,
    paddingRight: 28,
    cursor: "pointer",
  };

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
            ServiceNow Ticket Draft
          </span>
        </div>
        <span
          style={{
            fontSize: 11,
            padding: "2px 8px",
            borderRadius: 4,
            border: "1px solid var(--border-default)",
            color: "var(--text-muted)",
          }}
        >
          Draft
        </span>
      </button>

      {expanded && (
        <div style={{ padding: "12px 16px 0 16px" }}>
          {loading ? (
            <SkeletonBlock lines={6} />
          ) : ticket ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <AiBorder edited={editedFields.has("title")}>
                <div style={labelStyle}>
                  Title
                  {editedFields.has("title") && <EditedBadge />}
                </div>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    markEdited("title");
                  }}
                  style={fieldStyle}
                />
              </AiBorder>

              <AiBorder edited={editedFields.has("description")}>
                <div style={labelStyle}>
                  Description
                  {editedFields.has("description") && <EditedBadge />}
                </div>
                <textarea
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    markEdited("description");
                  }}
                  rows={4}
                  style={fieldStyle}
                />
              </AiBorder>

              <AiBorder edited={editedFields.has("impact") || editedFields.has("urgency")}>
                <div style={{ display: "flex", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={labelStyle}>
                    Impact
                    {editedFields.has("impact") && <EditedBadge />}
                  </div>
                  <div style={{ position: "relative" }}>
                    <select
                      value={impact}
                      onChange={(e) => {
                        setImpact(e.target.value);
                        markEdited("impact");
                      }}
                      style={selectStyle}
                    >
                      {IMPACT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={12}
                      style={{
                        position: "absolute",
                        right: 10,
                        top: "50%",
                        transform: "translateY(-50%)",
                        pointerEvents: "none",
                        color: "var(--text-muted)",
                      }}
                    />
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={labelStyle}>Urgency</div>
                  <div style={{ position: "relative" }}>
                    <select
                      value={urgency}
                      onChange={(e) => {
                        setUrgency(e.target.value);
                        markEdited("urgency");
                      }}
                      style={selectStyle}
                    >
                      {URGENCY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={12}
                      style={{
                        position: "absolute",
                        right: 10,
                        top: "50%",
                        transform: "translateY(-50%)",
                        pointerEvents: "none",
                        color: "var(--text-muted)",
                      }}
                    />
                  </div>
                </div>
              </div>
              </AiBorder>

              <AiBorder edited={editedFields.has("affected_cis")}>
                <div style={labelStyle}>
                  Affected CIs
                  {editedFields.has("affected_cis") && <EditedBadge />}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                  }}
                >
                  {affectedCis.map((ci) => (
                    <span
                      key={ci}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "3px 8px",
                        borderRadius: 4,
                        fontSize: 12,
                        fontFamily: "'JetBrains Mono', monospace",
                        fontWeight: 500,
                        background: "var(--bg-overlay)",
                        border: "1px solid var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {ci}
                      <button
                        onClick={() => removeCi(ci)}
                        style={{
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 0,
                          display: "flex",
                          color: "var(--text-muted)",
                        }}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </AiBorder>

              <AiBorder>
                <div style={labelStyle}>Recommended Actions</div>
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 6,
                    background: "var(--bg-base)",
                    border: "1px solid var(--border-default)",
                  }}
                >
                  <ul
                    style={{
                      listStyle: "disc",
                      paddingLeft: 18,
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {ticket.recommended_actions.map((action, i) => (
                      <li
                        key={i}
                        style={{
                          fontSize: 13,
                          color: "var(--text-secondary)",
                          lineHeight: 1.5,
                        }}
                      >
                        {action}
                      </li>
                    ))}
                  </ul>
                </div>
              </AiBorder>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={copyToClipboard}
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border-default)",
                    background: "var(--bg-base)",
                    color: "var(--text-secondary)",
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  <Copy size={14} />
                  {copied ? "Copied!" : "Copy to Clipboard"}
                </button>
                <button
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "none",
                    background: "var(--critical)",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <Send size={14} />
                  Send to ServiceNow
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 12,
                  fontSize: 11,
                  color: "var(--text-muted)",
                }}
              >
                <span
                  style={{
                    borderLeft: "2px solid var(--ai)",
                    paddingLeft: 6,
                  }}
                >
                  AI-generated
                </span>
                {editedFields.size > 0 && (
                  <span
                    style={{
                      borderLeft: "2px solid var(--info)",
                      paddingLeft: 6,
                    }}
                  >
                    Edited by engineer
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
              No ticket draft available.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
