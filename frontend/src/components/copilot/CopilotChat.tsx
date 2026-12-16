// ABOUTME: Chat interface for follow-up questions about an incident.
// ABOUTME: Shows conversation history with user/assistant bubbles and a fixed bottom input.

import { useState, useRef, useEffect } from "react";
import { ArrowUp, MessageSquare } from "lucide-react";
import type { ChatMessage } from "../../types/copilot";
import { copilotApi } from "../../lib/api";
import AiBadge from "./AiBadge";

interface CopilotChatProps {
  incidentId: string;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
}

function TypingIndicator() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "8px 12px",
        borderLeft: "2px solid var(--ai)",
      }}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: "var(--ai)",
            animation: "pulse 1.4s ease-in-out infinite",
            animationDelay: `${i * 0.2}s`,
          }}
        />
      ))}
    </div>
  );
}

function DeviceChipInline({ text }: { text: string }) {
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
      {text}
    </code>
  );
}

function renderMessageText(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return <DeviceChipInline key={i} text={part.slice(1, -1)} />;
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
        borderTop: "1px solid var(--border-default)",
        minHeight: 0,
        flex: "0 0 auto",
      }}
    >
      {messages.length > 0 && (
        <div
          ref={scrollRef}
          style={{
            padding: "12px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
            maxHeight: 300,
            overflowY: "auto",
          }}
        >
          {messages.length === 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "24px 0",
                color: "var(--text-muted)",
                fontSize: 13,
              }}
            >
              <MessageSquare size={16} />
              No questions yet — ask the copilot about this incident.
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: msg.role === "user" ? "flex-end" : "flex-start",
                gap: 4,
              }}
            >
              <div
                style={{
                  maxWidth: "85%",
                  padding: "8px 12px",
                  borderRadius: 10,
                  fontSize: 13,
                  lineHeight: 1.6,
                  ...(msg.role === "user"
                    ? {
                        background: "var(--bg-overlay)",
                        color: "var(--text-primary)",
                        borderBottomRightRadius: 2,
                      }
                    : {
                        borderLeft: "2px solid var(--ai)",
                        paddingLeft: 12,
                        color: "var(--text-secondary)",
                        borderBottomLeftRadius: 2,
                      }),
                }}
              >
                {renderMessageText(msg.content)}
              </div>
              {msg.role === "assistant" && (msg.model || msg.latency_ms) && (
                <div
                  style={{
                    display: "flex",
                    gap: 4,
                  }}
                >
                  {msg.model && <AiBadge>{msg.model}</AiBadge>}
                  {msg.latency_ms && <AiBadge>{msg.latency_ms}ms</AiBadge>}
                </div>
              )}
            </div>
          ))}

          {sending && <TypingIndicator />}
        </div>
      )}

      {messages.length === 0 && !sending && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "24px 16px",
            color: "var(--text-muted)",
            fontSize: 13,
          }}
        >
          <MessageSquare size={16} />
          No questions yet — ask the copilot about this incident.
        </div>
      )}

      <div
        style={{
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          gap: 8,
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
            padding: "10px 14px",
            borderRadius: 20,
            border: "1px solid var(--border-default)",
            background: "var(--bg-base)",
            color: "var(--text-primary)",
            fontSize: 13,
            outline: "none",
          }}
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || sending}
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            border: "none",
            background:
              input.trim() && !sending ? "var(--ai)" : "var(--bg-overlay)",
            color: input.trim() && !sending ? "#fff" : "var(--text-muted)",
            cursor: input.trim() && !sending ? "pointer" : "default",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            transition: "background 0.2s, color 0.2s",
          }}
        >
          <ArrowUp size={18} />
        </button>
      </div>
    </div>
  );
}
