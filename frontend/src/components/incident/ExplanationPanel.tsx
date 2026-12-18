// ABOUTME: "Why X ranks #N" single-column evidence panel for the right column.
// ABOUTME: Header, confidence card, signal bars (scrollable), pinned action bar at bottom.

import { useState } from "react";
import { Shield, Clock, Target, Radio, Activity, Settings, Sparkles, Info, Check, ArrowUpRight, X, CheckCircle } from "lucide-react";
import type { Candidate, Incident, SignalScores } from "../../types/incident";
import { incidentsApi } from "../../lib/api";
import { Button } from "../ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";

const SIGNAL_META: Record<keyof SignalScores, {
  label: string;
  icon: typeof Shield;
  hint: (v: number) => string;
  tags?: string[];
}> = {
  coverage: { label: "Coverage", icon: Target, hint: () => "Failure zone covers", tags: undefined },
  time_first: { label: "Time first", icon: Clock, hint: () => "First device to alarm in the storm", tags: undefined },
  direct_evidence: { label: "Direct evidence", icon: Shield, hint: () => "Fault alarms present on this device", tags: ["link_down", "device_unreachable"] },
  precision: { label: "Precision", icon: Activity, hint: () => "Blast radius matches alarm pattern closely", tags: undefined },
  silence: { label: "Silence", icon: Radio, hint: () => "Expected to alarm but stayed silent", tags: undefined },
  change_correlation: { label: "Change corr.", icon: Settings, hint: () => "Config/firmware change within 60 min", tags: undefined },
};

function confColor(c: number): string {
  if (c >= 0.7) return "var(--success)";
  if (c >= 0.4) return "var(--warning)";
  return "var(--critical)";
}

function confLabel(c: number): string {
  if (c >= 0.7) return "Moderate-high confidence.";
  if (c >= 0.4) return "Moderate confidence.";
  if (c > 0) return "Low confidence.";
  return "Very low confidence.";
}

const TERMINAL = new Set(["approved", "rejected"]);

interface Props {
  candidate: Candidate | null;
  totalCandidates?: number;
  topConfidence?: number;
  incident?: Incident;
  onUpdate?: (updated: Incident) => void;
  onTimelineRefresh?: () => void;
  topCandidateName?: string;
  alarmingDeviceCount?: number;
}

export default function ExplanationPanel({
  candidate, totalCandidates, topConfidence,
  incident, onUpdate, onTimelineRefresh, topCandidateName,
  alarmingDeviceCount,
}: Props) {
  const [acting, setActing] = useState(false);
  const [openPopover, setOpenPopover] = useState<string | null>(null);

  if (!candidate) {
    return (
      <div className="h-full rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25 flex items-center justify-center text-[var(--text-muted)] text-[12px]">
        Select a candidate to see evidence.
      </div>
    );
  }

  const signalOrder = Object.keys(SIGNAL_META) as (keyof SignalScores)[];
  const allSignals = signalOrder
    .filter((key) => candidate.signals[key] > 0)
    .map((key) => [key, candidate.signals[key]] as [keyof SignalScores, number]);

  const isTopCandidate = candidate.rank === 1;
  const displayConfidence = isTopCandidate ? candidate.confidence : (topConfidence ?? 0);

  const disabled = incident ? TERMINAL.has(incident.status) || acting : true;
  const escalateDisabled = disabled || incident?.status === "escalated";

  async function handleAction(action: "approve" | "reject" | "escalate") {
    if (!incident || !onUpdate) return;
    setActing(true);
    try {
      const fn = action === "approve" ? incidentsApi.approve : action === "reject" ? incidentsApi.reject : incidentsApi.escalate;
      const updated = await fn(incident.id);
      onUpdate(updated);
      onTimelineRefresh?.();
    } catch { /* */ } finally {
      setActing(false);
      setOpenPopover(null);
    }
  }

  return (
    <div
      className="h-full rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25 overflow-hidden"
      style={{ display: "flex", flexDirection: "column", minWidth: 0 }}
    >
      {/* Approved/rejected note */}
      {incident?.status === "approved" && (
        <div className="flex-none flex items-center gap-2 px-5 py-2 bg-[var(--success-muted)] text-[var(--success)] text-[11px] font-medium">
          <CheckCircle size={12} /> Root cause approved — {candidate.device_name}
        </div>
      )}
      {incident?.status === "rejected" && (
        <div className="flex-none flex items-center gap-2 px-5 bg-[var(--critical-muted)] text-[var(--critical)] text-[10px] font-medium" style={{ height: 28 }}>
          <X size={11} /> Analysis rejected
        </div>
      )}

      {/* Header + confidence inline */}
      <div className="flex-none px-5 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div style={{ minWidth: 0 }}>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={14} className="text-[var(--ai)] shrink-0" />
              <h3 className="text-[15px] font-semibold text-[var(--text-primary)] leading-tight" style={{ overflowWrap: "anywhere", minWidth: 0 }}>
                Why it ranks #{candidate.rank}
              </h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Rank <span className="font-mono font-semibold">#{candidate.rank}</span> of{" "}
              <span className="font-mono font-semibold">{totalCandidates}</span> · score{" "}
              <span className="font-mono font-semibold">{candidate.score.toFixed(4)}</span>
            </p>
          </div>
          <div className="shrink-0 rounded-lg bg-[var(--bg-overlay)] border border-[var(--border-default)]/30 px-3 py-1.5 text-center" title={`${confLabel(displayConfidence)} Review evidence before approving.`}>
            <span
              className="font-mono text-[20px] font-bold leading-none tabular-nums block"
              style={{ color: confColor(displayConfidence) }}
            >
              {(displayConfidence * 100).toFixed(1)}%
            </span>
            <span className="text-[8px] text-[var(--text-muted)] leading-tight">confidence</span>
          </div>
        </div>
      </div>

      {/* Signal bars */}
      <div className="flex-1 overflow-y-auto px-5 pb-3" style={{ minHeight: 0 }}>
        <div className="space-y-4">
          {allSignals.map(([key, value]) => {
            const meta = SIGNAL_META[key];
            const coverageHint = key === "coverage" && alarmingDeviceCount
              ? `Failure zone covers ${Math.round(value * alarmingDeviceCount)} of ${alarmingDeviceCount} alarming devices`
              : meta.hint(value);
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)]">{meta.label}</span>
                  <span className="font-mono text-[15px] font-bold text-[var(--text-primary)] tabular-nums">{value.toFixed(2)}</span>
                </div>
                <div className="w-full h-[7px] rounded-full bg-[var(--bg-overlay)] mb-2">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(value * 100, 100)}%`, background: "var(--info)" }}
                  />
                </div>
                {meta.tags && value > 0 ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] text-[var(--text-muted)]">{meta.hint(value)}</span>
                    {meta.tags.map((tag) => (
                      <span key={tag} className="font-mono text-[11px] px-2.5 py-0.5 rounded-md text-[var(--info)] bg-[var(--info-muted)] border border-[var(--info)]/20">
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]" style={{ overflowWrap: "anywhere" }}>{coverageHint}</p>
                )}
              </div>
            );
          })}
          {allSignals.length === 0 && (
            <p className="text-[12px] text-[var(--text-muted)]">No active signals for this candidate.</p>
          )}
        </div>
      </div>

      {/* Action bar — pinned at bottom */}
      {incident && (
        <div className="flex-none border-t border-[var(--border-default)]/20 px-5 py-3">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)] mb-2.5">
            <Info size={11} className="shrink-0" />
            <span>Human decision required · confirmation before action</span>
          </div>
          <div className="flex items-center gap-2" data-testid="action-bar">
            <Popover open={openPopover === "approve"} onOpenChange={(o) => setOpenPopover(o ? "approve" : null)}>
              <PopoverTrigger asChild>
                <Button data-testid="btn-approve" variant="success" size="sm" disabled={disabled} className="gap-1 rounded-lg flex-1 text-[12px]" style={{ padding: "6px 10px", whiteSpace: "nowrap" }}>
                  <Check size={13} strokeWidth={2.5} /> Approve
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[300px] p-4" side="top">
                <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed mb-3">
                  Confirm <span className="font-semibold text-[var(--text-primary)]">{topCandidateName}</span> as the root cause?
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpenPopover(null)}>Cancel</Button>
                  <Button data-testid="confirm-approve" variant="success" size="sm" onClick={() => handleAction("approve")}>Confirm</Button>
                </div>
              </PopoverContent>
            </Popover>

            <Popover open={openPopover === "escalate"} onOpenChange={(o) => setOpenPopover(o ? "escalate" : null)}>
              <PopoverTrigger asChild>
                <Button data-testid="btn-escalate" variant="warning" size="sm" disabled={escalateDisabled} className="gap-1 rounded-lg text-[12px]" style={{ padding: "6px 10px", whiteSpace: "nowrap" }}>
                  <ArrowUpRight size={13} strokeWidth={2.5} /> Escalate
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[300px] p-4" side="top">
                <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed mb-3">
                  Escalate to a senior engineer for review?
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpenPopover(null)}>Cancel</Button>
                  <Button data-testid="confirm-escalate" variant="warning" size="sm" onClick={() => handleAction("escalate")}>Confirm</Button>
                </div>
              </PopoverContent>
            </Popover>

            <Popover open={openPopover === "reject"} onOpenChange={(o) => setOpenPopover(o ? "reject" : null)}>
              <PopoverTrigger asChild>
                <Button data-testid="btn-reject" variant="danger" size="sm" disabled={disabled} className="gap-1 rounded-lg text-[12px]" style={{ padding: "6px 10px", whiteSpace: "nowrap" }}>
                  <X size={13} strokeWidth={2.5} /> Reject
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[300px] p-4" side="top">
                <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed mb-3">
                  Reject this analysis? Re-investigation required.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpenPopover(null)}>Cancel</Button>
                  <Button data-testid="confirm-reject" variant="danger" size="sm" onClick={() => handleAction("reject")}>Confirm</Button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      )}
    </div>
  );
}
