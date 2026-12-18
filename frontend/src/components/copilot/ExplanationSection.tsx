// ABOUTME: Root cause explanation section showing RCA analysis, signal scores, and confidence.
// ABOUTME: Renders AI-generated markdown text with device-name chips and expandable signal details.

import { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import type { Explanation } from "../../types/copilot";
import type { Candidate } from "../../types/incident";
import AiBadge from "./AiBadge";
import ConfidenceBar from "./ConfidenceBar";
import Markdown from "./Markdown";
import SkeletonBlock from "./SkeletonBlock";

interface ExplanationSectionProps {
  explanation: Explanation | null;
  candidate: Candidate | null;
  loading: boolean;
}

interface SignalDisplay {
  label: string;
  key: keyof Candidate["signals"];
  color: (v: number) => string;
}

const SIGNALS: SignalDisplay[] = [
  {
    label: "Direct Evidence",
    key: "direct_evidence",
    color: (v) => (v > 0.5 ? "var(--success)" : "var(--warning)"),
  },
  {
    label: "Time-first",
    key: "time_first",
    color: (v) => (v > 0.5 ? "var(--success)" : "var(--warning)"),
  },
  {
    label: "Coverage is low",
    key: "coverage",
    color: (v) => (v > 0.5 ? "var(--success)" : "var(--warning)"),
  },
];

function signalDescription(key: string, value: number, deviceName: string): string {
  switch (key) {
    case "direct_evidence":
      return value > 0.5
        ? `${deviceName} has a \`link_down\` alarm, a primary fault indicator pointing directly to this device as the failure origin.`
        : `No direct fault indicators found on ${deviceName}.`;
    case "time_first":
      return value > 0.5
        ? `${deviceName} was the first device to alarm in the storm, consistent with being the originating failure point.`
        : `${deviceName} was not the first to alarm.`;
    case "coverage":
      return value < 0.3
        ? `Only ${Math.round(value * 100)}% of alarming devices fall within ${deviceName}'s blast radius. The storm may involve multiple independent faults, or the failure is propagating through redundant paths the blast-radius model does not fully capture.`
        : `${Math.round(value * 100)}% of alarming devices are within ${deviceName}'s blast radius.`;
    default:
      return "";
  }
}

function DeviceChip({ name }: { name: string }) {
  return (
    <code
      style={{
        padding: "1px 6px",
        borderRadius: 4,
        fontSize: 12,
        fontWeight: 500,
        background: "var(--bg-overlay)",
        border: "1px solid var(--border-default)",
        color: "var(--text-primary)",
      }}
    >
      {name}
    </code>
  );
}

function renderMarkdown(text: string) {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("# ")) {
      elements.push(
        <h3
          key={i}
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginTop: i > 0 ? 12 : 0,
            marginBottom: 4,
          }}
        >
          {renderInline(line.slice(2))}
        </h3>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h4
          key={i}
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginTop: 10,
            marginBottom: 4,
          }}
        >
          {renderInline(line.slice(3))}
        </h4>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <h5
          key={i}
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginTop: 8,
            marginBottom: 2,
          }}
        >
          {renderInline(line.slice(4))}
        </h5>
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      elements.push(
        <div
          key={i}
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            lineHeight: 1.6,
            paddingLeft: 14,
            display: "flex",
            gap: 6,
          }}
        >
          <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>&bull;</span>
          <span>{renderInline(line.slice(2))}</span>
        </div>
      );
    } else if (line.trim() === "---" || line.trim() === "***") {
      elements.push(
        <hr key={i} style={{ border: "none", borderTop: "1px solid var(--border-default)", margin: "8px 0" }} />
      );
    } else if (line.trim() === "") {
      elements.push(<div key={i} style={{ height: 6 }} />);
    } else {
      elements.push(
        <p
          key={i}
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            lineHeight: 1.6,
          }}
        >
          {renderInline(line)}
        </p>
      );
    }
  }

  return <>{elements}</>;
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("***") && part.endsWith("***")) {
      return (
        <strong key={i} style={{ color: "var(--text-primary)", fontWeight: 700, fontStyle: "italic" }}>
          {part.slice(3, -3)}
        </strong>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} style={{ color: "var(--text-primary)", fontWeight: 600 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} style={{ fontStyle: "italic" }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <DeviceChip key={i} name={part.slice(1, -1)} />;
    }
    return <span key={i}>{part}</span>;
  });
}

export default function ExplanationSection({
  explanation,
  candidate,
  loading,
}: ExplanationSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [sourcesExpanded, setSourcesExpanded] = useState(false);

  const deviceName = candidate?.device_name ?? "Unknown";
  const deviceType = candidate?.device_type ?? "unknown";
  const typeLabelMap: Record<string, string> = {
    router: "Router",
    switch: "Switch",
    olt: "OLT",
    server: "Server",
    power_feed: "Power Feed",
  };
  const typeLabel = typeLabelMap[deviceType] ?? deviceType;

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
          <span style={{ fontSize: 14, fontWeight: 600 }}>Explanation</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {loading && (
            <span
              style={{
                fontSize: 12,
                color: "var(--ai)",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  border: "2px solid var(--ai-muted)",
                  borderTopColor: "var(--ai)",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite",
                }}
              />
              Generating...
            </span>
          )}
          {!loading && explanation && (
            <span style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "'JetBrains Mono', monospace" }}>
              {(explanation.latency_ms / 1000).toFixed(1)}s
            </span>
          )}
        </div>
      </button>

      {expanded && (
        <div style={{ padding: "12px 16px 0 16px" }}>
          {loading ? (
            <SkeletonBlock lines={4} />
          ) : explanation && candidate ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <Markdown text={explanation.text} />

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {SIGNALS.map((sig) => {
                  const val = candidate.signals[sig.key];
                  return (
                    <div key={sig.key}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          marginBottom: 4,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              background: sig.color(val),
                              display: "inline-block",
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              color: "var(--text-primary)",
                            }}
                          >
                            {sig.label}
                          </span>
                        </div>
                        <span
                          style={{
                            fontSize: 12,
                            fontFamily: "'JetBrains Mono', monospace",
                            color: "var(--text-muted)",
                          }}
                        >
                          score {val.toFixed(2)}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: 13,
                          color: "var(--text-secondary)",
                          lineHeight: 1.5,
                          paddingLeft: 14,
                        }}
                      >
                        {signalDescription(sig.key, val, deviceName)}
                      </p>
                    </div>
                  );
                })}
              </div>

              <ConfidenceBar value={candidate.confidence} label="Confidence" />

              <button
                onClick={() => setSourcesExpanded(!sourcesExpanded)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-base)",
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                  fontSize: 13,
                  width: "100%",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <FileText size={14} />
                  <span>Based on {explanation.sources.length} data points</span>
                </div>
                {sourcesExpanded ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronRight size={14} />
                )}
              </button>
              {sourcesExpanded && (
                <div
                  style={{
                    padding: "8px 12px",
                    background: "var(--bg-base)",
                    borderRadius: "0 0 8px 8px",
                    marginTop: -12,
                    border: "1px solid var(--border-default)",
                    borderTop: "none",
                  }}
                >
                  {explanation.sources.map((src, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: 12,
                        fontFamily: "'JetBrains Mono', monospace",
                        color: "var(--text-muted)",
                        padding: "3px 0",
                      }}
                    >
                      {src}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
              No explanation available.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
