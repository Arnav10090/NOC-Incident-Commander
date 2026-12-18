// ABOUTME: Compact horizontal incident timeline strip with event dots and labels.
// ABOUTME: Single row header with disclaimer, dots below. Max ~60px height.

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
      className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25"
      style={{ padding: "6px 16px 8px" }}
    >
      {/* Header line: title left, disclaimer right */}
      <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
        <div className="flex items-center gap-3">
          <span className="text-[12px] font-semibold text-[var(--text-primary)]">Incident timeline</span>
          <span className="text-[9px] text-[var(--text-muted)]">All times UTC</span>
        </div>
        <span className="text-[9px] text-[var(--text-muted)]">
          AI recommendations are decision support; final approval rests with the incident commander
        </span>
      </div>

      {events.length === 0 ? (
        <div className="text-[var(--text-muted)] text-[11px]">No events yet</div>
      ) : (
        <div className="flex items-start relative">
          {/* Track line */}
          <div
            className="absolute h-[2px] rounded-full"
            style={{
              top: 5,
              left: 8,
              right: 32,
              background: "linear-gradient(to right, #ef4444 0%, #3b82f6 35%, #10b981 70%, #64748b 100%)",
            }}
          />

          {events.map((evt) => (
            <div key={evt.id} className="flex-1 flex flex-col items-center relative" style={{ minWidth: 70 }}>
              <div
                className="w-3 h-3 rounded-full z-[1] relative ring-2 ring-[var(--bg-surface)]"
                style={{ background: eventColor(evt.event_type) }}
              />
              <div className="text-[11px] text-[var(--text-secondary)] mt-1 text-center leading-tight font-medium">
                {formatLabel(evt.event_type)}
              </div>
              <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                {formatTime(evt.timestamp)}
              </div>
            </div>
          ))}

          {/* Now dot */}
          <div className="flex flex-col items-center" style={{ minWidth: 60 }}>
            <div
              className="w-3 h-3 rounded-full border-[1.5px] border-[var(--text-muted)] bg-[var(--bg-surface)] z-[1] ring-2 ring-[var(--bg-surface)]"
            />
            <div className="text-[11px] text-[var(--text-secondary)] mt-1 font-medium">Now</div>
            <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
              {events.length > 0 ? elapsedSince(events[0].timestamp) : ""}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
