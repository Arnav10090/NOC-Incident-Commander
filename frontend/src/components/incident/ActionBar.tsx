// ABOUTME: Action buttons for incident lifecycle: Approve, Escalate, Reject.
// ABOUTME: Equal-width buttons with spacious confirmation popovers.

import { useState } from "react";
import { Check, ArrowUpRight, X } from "lucide-react";
import type { Incident } from "../../types/incident";
import { incidentsApi } from "../../lib/api";
import { Button } from "../ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";

const TERMINAL = new Set(["approved", "rejected"]);

interface Props {
  incident: Incident;
  onUpdate: (updated: Incident) => void;
  onTimelineRefresh: () => void;
  topCandidateName?: string;
}

export default function ActionBar({ incident, onUpdate, onTimelineRefresh, topCandidateName }: Props) {
  const [acting, setActing] = useState(false);
  const [openPopover, setOpenPopover] = useState<string | null>(null);
  const disabled = TERMINAL.has(incident.status) || acting;
  const escalateDisabled = disabled || incident.status === "escalated";

  async function handleAction(action: "approve" | "reject" | "escalate") {
    setActing(true);
    try {
      const fn = action === "approve" ? incidentsApi.approve : action === "reject" ? incidentsApi.reject : incidentsApi.escalate;
      const updated = await fn(incident.id);
      onUpdate(updated);
      onTimelineRefresh();
    } catch {
      /* */
    } finally {
      setActing(false);
      setOpenPopover(null);
    }
  }

  const topName = incident.top_candidate?.device_name || "unknown";
  const topType = incident.top_candidate?.device_type || "device";
  const shortId = incident.id.slice(0, 8);

  const actions = [
    {
      key: "approve",
      icon: <Check size={16} strokeWidth={2.5} />,
      label: topCandidateName ? `Approve ${topCandidateName}` : "Approve",
      variant: "ghost-success" as const,
      isDisabled: disabled,
      title: "Approve Root Cause",
      subtitle: "Confirm the identified device as the root cause",
      body: (
        <>
          Device <span className="font-mono font-semibold text-[var(--text-primary)]">{topName}</span>
          <span className="text-[var(--text-muted)]"> ({topType})</span> will be marked as the confirmed
          root cause for incident <span className="font-mono font-semibold text-[var(--text-primary)]">INC-{shortId}</span>.
          <br /><br />
          The incident will be resolved and no further analysis will be performed.
        </>
      ),
      accentColor: "#059669",
      accentBg: "#05966915",
    },
    {
      key: "escalate",
      icon: <ArrowUpRight size={16} strokeWidth={2.5} />,
      label: "Escalate",
      variant: "ghost-warning" as const,
      isDisabled: escalateDisabled,
      title: "Escalate to Senior",
      subtitle: "Request senior engineer review",
      body: (
        <>
          Incident <span className="font-mono font-semibold text-[var(--text-primary)]">INC-{shortId}</span> will
          be escalated for senior engineer review.
          <br /><br />
          The current analysis and all candidates will be preserved for review.
        </>
      ),
      accentColor: "#d97706",
      accentBg: "#d9770615",
    },
    {
      key: "reject",
      icon: <X size={16} strokeWidth={2.5} />,
      label: "Reject",
      variant: "ghost-danger" as const,
      isDisabled: disabled,
      title: "Reject Analysis",
      subtitle: "Mark analysis as incorrect",
      body: (
        <>
          The RCA analysis for <span className="font-mono font-semibold text-[var(--text-primary)]">INC-{shortId}</span> will
          be rejected.
          <br /><br />
          This indicates the engine's root cause determination was incorrect and the incident requires re-investigation.
        </>
      ),
      accentColor: "#dc2626",
      accentBg: "#dc262615",
    },
  ];

  return (
    <div
      data-testid="action-bar"
      className="flex flex-col justify-center gap-2.5 bg-[var(--bg-surface)] rounded px-4 py-4 w-[220px] shrink-0"
    >
      {actions.map((a) => (
        <Popover key={a.key} open={openPopover === a.key} onOpenChange={(o) => setOpenPopover(o ? a.key : null)}>
          <PopoverTrigger asChild>
            <Button
              data-testid={`btn-${a.key}`}
              variant={a.variant}
              disabled={a.isDisabled}
              className="w-full h-12 text-[15px] gap-2.5 rounded-lg justify-center font-semibold"
            >
              {a.icon} {a.label}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[420px] p-0 overflow-hidden">
            {/* Accent top bar */}
            <div className="h-1" style={{ background: a.accentColor }} />

            {/* Header */}
            <div className="px-7 pt-6 pb-2">
              <div className="flex items-center gap-3 mb-1">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: a.accentBg, color: a.accentColor }}
                >
                  {a.icon}
                </div>
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--text-primary)] leading-tight tracking-[-0.01em]">
                    {a.title}
                  </h3>
                  <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                    {a.subtitle}
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="px-7 pb-6 pt-3">
              <p className="text-[13px] text-[var(--text-secondary)] leading-[1.7]">
                {a.body}
              </p>
            </div>

            {/* Footer */}
            <div className="px-7 py-4 bg-[#0b0f1a] border-t border-[#1e293b] flex justify-end gap-3">
              <Button variant="ghost" size="md" className="w-[100px]" onClick={() => setOpenPopover(null)}>
                Cancel
              </Button>
              <Button
                data-testid={`confirm-${a.key}`}
                variant={a.key === "approve" ? "success" : a.key === "escalate" ? "warning" : "danger"}
                size="md"
                className="w-[130px]"
                onClick={() => handleAction(a.key as "approve" | "reject" | "escalate")}
              >
                {a.icon} {a.label}
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      ))}
    </div>
  );
}
