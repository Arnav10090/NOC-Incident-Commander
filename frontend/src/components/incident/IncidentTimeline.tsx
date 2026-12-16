// ABOUTME: Horizontal timeline showing incident lifecycle events with descriptions visible.
// ABOUTME: Taller strip, timestamps readable at 11px, event descriptions shown inline.

import type { TimelineEvent } from "../../types/incident";
import { Card } from "../ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";

function eventColor(type: string): string {
  switch (type) {
    case "storm_detected": return "#ef4444";
    case "analysis_started":
    case "analysis_complete": return "#3b82f6";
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
  return type.replace(/_/g, " ");
}

interface Props {
  events: TimelineEvent[];
}

export default function IncidentTimeline({ events }: Props) {
  return (
    <Card data-testid="incident-timeline" className="flex-1 px-6 py-5 flex flex-col justify-center rounded-lg">
      <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] mb-4">
        Incident Timeline
      </div>

      {events.length === 0 ? (
        <div className="text-[var(--text-muted)] text-[12px]">No events yet</div>
      ) : (
        <TooltipProvider delayDuration={200}>
          <div className="flex items-start relative">
            {/* Track line */}
            <div
              className="absolute h-[2px] bg-[var(--border-default)]"
              style={{ top: 6, left: 6, right: 30 }}
            />

            {events.map((evt) => (
              <Tooltip key={evt.id}>
                <TooltipTrigger asChild>
                  <div className="flex-1 flex flex-col items-center relative min-w-[90px] cursor-default">
                    {/* Dot with ring */}
                    <div className="relative">
                      <div
                        className="w-3 h-3 rounded-full z-[1] relative ring-[3px] ring-[var(--bg-base)]"
                        style={{ background: eventColor(evt.event_type) }}
                      />
                    </div>
                    {/* Label */}
                    <div className="text-[11px] text-[var(--text-secondary)] mt-2 text-center leading-tight capitalize font-medium">
                      {formatLabel(evt.event_type)}
                    </div>
                    {/* Time */}
                    <div className="font-mono text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                      {formatTime(evt.timestamp)}
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <div className="font-medium text-[var(--text-primary)] mb-0.5 capitalize">
                    {formatLabel(evt.event_type)}
                  </div>
                  <div className="text-[var(--text-secondary)]">{evt.description}</div>
                  <div className="font-mono text-[var(--text-muted)] mt-1">{formatTime(evt.timestamp)}</div>
                </TooltipContent>
              </Tooltip>
            ))}

            {/* Now dot */}
            <div className="flex flex-col items-center min-w-[44px]">
              <div
                className="w-3 h-3 rounded-full border-2 border-[var(--text-muted)] bg-transparent z-[1] ring-[3px] ring-[var(--bg-base)]"
                style={{ animation: "pulse 2s infinite" }}
              />
              <div className="text-[11px] text-[var(--text-muted)] mt-2 font-medium">now</div>
            </div>
          </div>
        </TooltipProvider>
      )}
    </Card>
  );
}
