// ABOUTME: Horizontal incident timeline with colored track, event dots, and labels.
// ABOUTME: Matches mockup — red start, blue middle, green/grey end, "Now" indicator.

import type { TimelineEvent } from "../../types/incident";

function eventColor(type: string): string {
  switch (type) {
    case "storm_detected": return "#ef4444";
    case "analysis_started": return "#3b82f6";
    case "analysis_complete": return "#10b981";
    case "approved": return "#10b981";
    case "rejected": return "#ef4444";
    case "escalated": return "#f59e0b";
    default: return "#64748b";
  }
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatLabel(type: string): string {
  const s = type.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function elapsedSince(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h > 0) return `${h}h elapsed`;
  return `${m}m elapsed`;
}

interface Props {
  events: TimelineEvent[];
}

export default function IncidentTimeline({ events }: Props) {
  return (
    <div
      data-testid="incident-timeline"
      className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25 px-6 py-5 flex-1"
    >
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-[14px] font-bold text-[var(--text-primary)]">Incident timeline</h3>
        <span className="text-[11px] text-[var(--text-muted)]">All times UTC</span>
      </div>

      {events.length === 0 ? (
        <div className="text-[var(--text-muted)] text-[12px]">No events yet</div>
      ) : (
        <div className="flex items-start relative">
          {/* Track line */}
          <div
            className="absolute h-[3px] rounded-full"
            style={{
              top: 6,
              left: 8,
              right: 40,
              background: "linear-gradient(to right, #ef4444 0%, #3b82f6 35%, #10b981 70%, #64748b 100%)",
            }}
          />

          {events.map((evt) => (
            <div key={evt.id} className="flex-1 flex flex-col items-center relative min-w-[100px]">
              {/* Dot */}
              <div
                className="w-3.5 h-3.5 rounded-full z-[1] relative ring-[3px] ring-[var(--bg-surface)]"
                style={{ background: eventColor(evt.event_type) }}
              />
              {/* Label */}
              <div className="text-[12px] text-[var(--text-secondary)] mt-3 text-center leading-tight font-semibold">
                {formatLabel(evt.event_type)}
              </div>
              {/* Time */}
              <div className="font-mono text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                {formatTime(evt.timestamp)}
              </div>
            </div>
          ))}

          {/* Now dot */}
          <div className="flex flex-col items-center min-w-[80px]">
            <div
              className="w-3.5 h-3.5 rounded-full border-2 border-[var(--text-muted)] bg-[var(--bg-surface)] z-[1] ring-[3px] ring-[var(--bg-surface)]"
              style={{ animation: "pulse-border 2s infinite" }}
            />
            <div className="text-[12px] text-[var(--text-secondary)] mt-3 font-semibold">Now · awaiting review</div>
            <div className="font-mono text-[11px] text-[var(--text-muted)] mt-1 italic">
              {events.length > 0 ? elapsedSince(events[0].timestamp) : ""}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
