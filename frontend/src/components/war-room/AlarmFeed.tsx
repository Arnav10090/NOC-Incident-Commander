// ABOUTME: Scrolling alarm feed panel showing real-time alarms with severity badges.
// ABOUTME: Displays newest alarms first with severity filtering, click highlights device on topology.

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Alarm, AlarmSeverity } from "../../types/alarm";
import { relativeTime, severityColor, severityBg } from "../../lib/utils";

const SEVERITY_ORDER: AlarmSeverity[] = [
  "critical",
  "major",
  "minor",
  "warning",
];

interface Props {
  alarms: Alarm[];
  loading: boolean;
  onSelectDevice?: (deviceId: string) => void;
}

export default function AlarmFeed({ alarms, loading, onSelectDevice }: Props) {
  const [filter, setFilter] = useState<AlarmSeverity | "all">("all");

  const filtered =
    filter === "all" ? alarms : alarms.filter((a) => a.severity === filter);

  return (
    <div
      style={{
        width: 320,
        minWidth: 320,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "10px 12px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--success)",
              animation: "pulse 2s ease-in-out infinite",
            }}
          />
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-secondary)",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            Live Alarms
          </span>
        </div>
        <span
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
            color: "var(--text-muted)",
          }}
        >
          {filtered.length}
        </span>
      </div>

      {/* Severity filters */}
      <div
        style={{
          display: "flex",
          gap: 4,
          padding: "8px 12px",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <FilterPill
          label="All"
          active={filter === "all"}
          onClick={() => setFilter("all")}
        />
        {SEVERITY_ORDER.map((s) => (
          <FilterPill
            key={s}
            label={s}
            active={filter === s}
            color={severityColor(s)}
            onClick={() => setFilter(s)}
          />
        ))}
      </div>

      {/* Alarm list */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
        {loading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              style={{
                height: 68,
                margin: "2px 8px",
                background: "var(--bg-overlay)",
                borderRadius: 4,
                animation: "pulse 1.5s ease-in-out infinite",
              }}
            />
          ))
        ) : filtered.length === 0 ? (
          <div
            style={{
              padding: 24,
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: 13,
            }}
          >
            No alarms
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {filtered.map((alarm) => (
              <motion.div
                key={alarm.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <AlarmRow
                  alarm={alarm}
                  onClick={() => onSelectDevice?.(alarm.device_id)}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}

function AlarmRow({
  alarm,
  onClick,
}: {
  alarm: Alarm;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 12px",
        minHeight: 68,
        borderBottom: "1px solid var(--border-default)",
        cursor: "pointer",
        transition: "background 0.1s",
      }}
      onMouseEnter={(e) =>
        (e.currentTarget.style.background = "var(--bg-overlay)")
      }
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      {/* Severity badge */}
      <span
        style={{
          fontSize: 10,
          fontWeight: 600,
          textTransform: "uppercase",
          padding: "2px 6px",
          borderRadius: 2,
          color: severityColor(alarm.severity),
          background: severityBg(alarm.severity),
          whiteSpace: "nowrap",
        }}
      >
        {alarm.severity.slice(0, 4)}
      </span>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {alarm.device_id}
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {alarm.alarm_type}
        </div>
      </div>

      {/* Timestamp */}
      <span
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 11,
          color: "var(--text-muted)",
          whiteSpace: "nowrap",
        }}
      >
        {relativeTime(alarm.timestamp)}
      </span>
    </div>
  );
}

function FilterPill({
  label,
  active,
  color,
  onClick,
}: {
  label: string;
  active: boolean;
  color?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        fontSize: 10,
        fontWeight: 500,
        textTransform: "uppercase",
        padding: "3px 8px",
        borderRadius: 2,
        border: "1px solid",
        borderColor: active
          ? color || "var(--text-secondary)"
          : "var(--border-default)",
        background: active
          ? color
            ? `${color}15`
            : "var(--bg-overlay)"
          : "transparent",
        color: active ? color || "var(--text-primary)" : "var(--text-muted)",
        cursor: "pointer",
        transition: "all 0.15s ease",
      }}
    >
      {label}
    </button>
  );
}
