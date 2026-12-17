// ABOUTME: Full-height chat interface for AI copilot follow-up questions.
// ABOUTME: Markdown rendering, spacious layout, persisted conversation, typing indicator.

import { useState, useRef, useEffect } from "react";
import { ArrowUp, Bot, User } from "lucide-react";
import type { ChatMessage } from "../../types/copilot";
import { copilotApi } from "../../lib/api";
import AiBadge from "./AiBadge";
import Markdown from "./Markdown";

interface CopilotChatProps {
  incidentId: string;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
}

function TypingIndicator() {
  return (
    <div style={{ display: "flex", gap: 12, padding: "16px 20px" }}>
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: 8,
          background: "var(--ai-muted)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Bot size={14} style={{ color: "var(--ai)" }} />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "10px 16px",
          borderRadius: 12,
          background: "var(--bg-base)",
          border: "1px solid var(--border-default)",
        }}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: "var(--ai)",
              animation: "pulse 1.4s ease-in-out infinite",
              animationDelay: `${i * 0.2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function renderMarkdownChat(text: string): React.ReactNode {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("# ")) {
      elements.push(
        <div key={i} style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginTop: 8, marginBottom: 4 }}>
          {renderInline(line.slice(2))}
        </div>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <div key={i} style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginTop: 6, marginBottom: 3 }}>
          {renderInline(line.slice(3))}
        </div>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <div key={i} style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginTop: 4, marginBottom: 2 }}>
          {renderInline(line.slice(4))}
        </div>
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      elements.push(
        <div key={i} style={{ display: "flex", gap: 8, paddingLeft: 4, marginBottom: 2 }}>
          <span style={{ color: "var(--ai)", flexShrink: 0, marginTop: 1 }}>&#x2022;</span>
          <span>{renderInline(line.slice(2))}</span>
        </div>
      );
    } else if (line.match(/^\d+\.\s/)) {
      const num = line.match(/^(\d+)\.\s/)?.[1];
      elements.push(
        <div key={i} style={{ display: "flex", gap: 8, paddingLeft: 4, marginBottom: 2 }}>
          <span style={{ color: "var(--ai)", flexShrink: 0, fontWeight: 600, fontSize: 12, marginTop: 1 }}>{num}.</span>
          <span>{renderInline(line.replace(/^\d+\.\s/, ""))}</span>
        </div>
      );
    } else if (line.trim() === "---" || line.trim() === "***") {
      elements.push(
        <hr key={i} style={{ border: "none", borderTop: "1px solid var(--border-default)", margin: "6px 0" }} />
      );
    } else if (line.trim() === "") {
      elements.push(<div key={i} style={{ height: 6 }} />);
    } else {
      elements.push(
        <div key={i} style={{ marginBottom: 2 }}>
          {renderInline(line)}
        </div>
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
      return (
        <code
          key={i}
          style={{
            padding: "1px 6px",
            borderRadius: 4,
            fontSize: 11,
            fontWeight: 500,
            background: "var(--bg-overlay)",
            border: "1px solid var(--border-default)",
            color: "var(--text-primary)",
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function CopilotChat({
  incidentId,
  messages,
  onMessagesChange,
}: CopilotChatProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = { role: "user", content: text };
    const updated = [...messages, userMsg];
    onMessagesChange(updated);
    setInput("");
    setSending(true);

    try {
      const response = await copilotApi.chat(incidentId, text);
      const assistantMsg: ChatMessage = {
        role: "assistant",
        content: response.message,
        model: response.model,
        latency_ms: response.latency_ms,
      };
      onMessagesChange([...updated, assistantMsg]);
    } catch {
      const errorMsg: ChatMessage = {
        role: "assistant",
        content: "Sorry, I encountered an error processing your question. Please try again.",
      };
      onMessagesChange([...updated, errorMsg]);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
      }}
    >
      {/* Messages area */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          overflowY: "auto",
          minHeight: 0,
          padding: "8px 0",
        }}
      >
        {messages.length === 0 && !sending && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              padding: "60px 32px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                background: "var(--ai-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Bot size={24} style={{ color: "var(--ai)" }} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
              Ask about this incident
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5, maxWidth: 280 }}>
              Ask follow-up questions about the root cause, blast radius, remediation steps, or anything else.
            </div>
          </div>
        )}

        {messages.map((msg, i) =>
          msg.role === "user" ? (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                padding: "8px 20px",
              }}
            >
              <div
                style={{
                  maxWidth: "80%",
                  padding: "10px 14px",
                  borderRadius: "14px 14px 4px 14px",
                  fontSize: 13,
                  lineHeight: 1.6,
                  background: "linear-gradient(135deg, var(--ai-muted), rgba(167,139,250,0.08))",
                  border: "1px solid rgba(167,139,250,0.2)",
                  color: "var(--text-primary)",
                }}
              >
                {msg.content}
              </div>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: "var(--bg-overlay)",
                  border: "1px solid var(--border-default)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <User size={14} style={{ color: "var(--text-muted)" }} />
              </div>
            </div>
          ) : (
            <div
              key={i}
              style={{
                display: "flex",
                gap: 10,
                padding: "8px 20px",
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: "var(--ai-muted)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Bot size={14} style={{ color: "var(--ai)" }} />
              </div>
              <div style={{ maxWidth: "85%", display: "flex", flexDirection: "column", gap: 6 }}>
                <div
                  style={{
                    padding: "12px 16px",
                    borderRadius: "4px 14px 14px 14px",
                    fontSize: 13,
                    lineHeight: 1.7,
                    color: "var(--text-secondary)",
                    background: "var(--bg-base)",
                    border: "1px solid var(--border-default)",
                    borderLeft: "2px solid var(--ai)",
                  }}
                >
                  <Markdown text={msg.content} />
                </div>
                {(msg.model || msg.latency_ms) && (
                  <div style={{ display: "flex", gap: 4, paddingLeft: 2 }}>
                    {msg.model && <AiBadge>{msg.model}</AiBadge>}
                    {msg.latency_ms && <AiBadge>{(msg.latency_ms / 1000).toFixed(1)}s</AiBadge>}
                  </div>
                )}
              </div>
            </div>
          )
        )}

        {sending && <TypingIndicator />}
      </div>

      {/* Input area */}
      <div
        style={{
          padding: "14px 16px 16px",
          borderTop: "1px solid var(--border-default)",
          background: "var(--bg-surface)",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "4px 4px 4px 16px",
            borderRadius: 14,
            border: "1px solid var(--border-default)",
            background: "var(--bg-base)",
            transition: "border-color 0.2s",
          }}
        >
          <input
            type="text"
            placeholder="Ask about this incident..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            style={{
              flex: 1,
              padding: "10px 0",
              border: "none",
              background: "transparent",
              color: "var(--text-primary)",
              fontSize: 13,
              outline: "none",
            }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || sending}
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              border: "none",
              background:
                input.trim() && !sending
                  ? "var(--ai)"
                  : "var(--bg-overlay)",
              color: input.trim() && !sending ? "#fff" : "var(--text-muted)",
              cursor: input.trim() && !sending ? "pointer" : "default",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              transition: "all 0.2s",
            }}
          >
            <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
