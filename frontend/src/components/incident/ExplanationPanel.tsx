// ABOUTME: "Why X ranks #N" panel with signal bars (left) + confidence (right) + action buttons.
// ABOUTME: Matches Manus mockup — signals as labeled rows, confidence as side panel.

import { useState } from "react";
import { AlertTriangle, Shield, Clock, Target, Radio, Activity, Settings, Sparkles, Info, Check, ArrowUpRight, X } from "lucide-react";
import type { Candidate, Incident, SignalScores } from "../../types/incident";
import { incidentsApi } from "../../lib/api";
import { Button } from "../ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import { cn } from "../../lib/utils";

const SIGNAL_META: Record<keyof SignalScores, {
  label: string;
  icon: typeof Shield;
  color: string;
  hint: (v: number) => string;
  tags?: string[];
}> = {
  coverage: { label: "Coverage", icon: Target, color: "var(--warning)", hint: () => "Failure zone covers", tags: undefined },
  time_first: { label: "Time first", icon: Clock, color: "var(--info)", hint: () => "First device to alarm in the storm", tags: undefined },
  direct_evidence: { label: "Direct evidence", icon: Shield, color: "var(--info)", hint: () => "Fault alarm tags", tags: ["link_down", "device_unreachable"] },
  precision: { label: "Precision", icon: Activity, color: "var(--success)", hint: () => "Blast radius matches alarm pattern closely", tags: undefined },
  silence: { label: "Silence", icon: Radio, color: "#8B5CF6", hint: () => "Expected to alarm but stayed silent", tags: undefined },
  change_correlation: { label: "Change corr.", icon: Settings, color: "var(--text-secondary)", hint: () => "Config/firmware change within 60 min", tags: undefined },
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

function barColor(value: number): string {
  if (value >= 0.8) return "var(--info)";
  if (value >= 0.5) return "var(--info)";
  return "var(--info)";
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
      <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25 px-6 py-8 text-[var(--text-muted)] text-[13px] text-center">
        Select a candidate to see the explanation.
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
    <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25 overflow-hidden">
      {/* ── Main content: signals (left) + confidence (right) ── */}
      <div className="flex flex-col min-[900px]:flex-row">
        {/* Left: Signal breakdown */}
        <div className="flex-1 px-8 py-8 min-[900px]:border-r min-[900px]:border-[var(--border-default)]/20">
          {/* Title */}
          <div className="flex items-center gap-2.5 mb-1">
            <Sparkles size={16} className="text-[var(--ai)]" />
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
              Why {candidate.device_name} ranks #{candidate.rank}
            </h3>
          </div>
          <p className="text-[12px] text-[var(--text-muted)] mb-5">
            Rank <span className="font-mono font-semibold">#{candidate.rank}</span> of{" "}
            <span className="font-mono font-semibold">{totalCandidates}</span> candidates
            · composite score <span className="font-mono font-semibold">{candidate.score.toFixed(4)}</span>
          </p>

          {/* Signal rows */}
          <div className="space-y-5">
            {allSignals.map(([key, value]) => {
              const meta = SIGNAL_META[key];
              const coverageHint = key === "coverage" && alarmingDeviceCount
                ? `Failure zone covers ${Math.round(value * alarmingDeviceCount)} of ${alarmingDeviceCount} alarming devices`
                : meta.hint(value);
              return (
                <div key={key}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">{meta.label}</span>
                    <span className="font-mono text-[14px] font-bold text-[var(--text-primary)] tabular-nums">{value.toFixed(2)}</span>
                  </div>
                  <div className="w-full h-[6px] rounded-full bg-[var(--bg-overlay)] mb-2">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(value * 100, 100)}%`, background: barColor(value) }}
                    />
                  </div>
                  {meta.tags && value > 0 ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-[var(--text-muted)] leading-relaxed">{meta.hint(value)}</span>
                      {meta.tags.map((tag) => (
                        <span key={tag} className="font-mono text-[11px] px-2.5 py-1 rounded-md text-[var(--info)] bg-[var(--info-muted)] border border-[var(--info)]/20">
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{coverageHint}</p>
                  )}
                </div>
              );
            })}
            {allSignals.length === 0 && (
              <p className="text-[12px] text-[var(--text-muted)]">No active signals for this candidate.</p>
            )}
          </div>
        </div>

        {/* Right: Confidence panel */}
        <div className="w-full min-[900px]:w-[300px] shrink-0 px-8 py-8 bg-[var(--bg-surface)]">
          {isTopCandidate ? (
            <>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">Top-candidate confidence</span>
                <span className="text-[10px] text-[var(--text-muted)]">Rank #1 only</span>
              </div>

              <div
                className="font-mono text-[36px] font-bold leading-none tabular-nums mt-2 mb-2"
                style={{ color: confColor(displayConfidence) }}
              >
                {(displayConfidence * 100).toFixed(1)}%
              </div>

              <div className="w-full h-[6px] rounded-full bg-[var(--bg-overlay)] mb-3">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(displayConfidence * 100, 2)}%`,
                    background: confColor(displayConfidence),
                  }}
                />
              </div>

              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                <span className="font-semibold" style={{ color: confColor(displayConfidence) }}>{confLabel(displayConfidence)}</span>
                {" "}Confidence reflects the gap between the top two candidates. Review evidence before approving.
              </p>
            </>
          ) : (
            <>
              <div className="text-[13px] font-semibold text-[var(--text-primary)] mb-4">Confidence</div>
              <div className="flex items-start gap-2.5 rounded-lg px-4 py-3 bg-[var(--bg-overlay)] border border-[var(--border-default)]/30">
                <Info size={14} className="text-[var(--text-muted)] shrink-0 mt-0.5" />
                <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                  Confidence is only calculated for the top-ranked candidate (#1).
                  You are viewing rank #{candidate.rank}.
                  {topConfidence !== undefined && (
                    <span className="block mt-2">
                      Top candidate confidence:{" "}
                      <span className="font-mono font-semibold" style={{ color: confColor(topConfidence) }}>
                        {(topConfidence * 100).toFixed(1)}%
                      </span>
                    </span>
                  )}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Action bar ── */}
      {incident && (
        <div className="border-t border-[var(--border-default)]/20 px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
            <Info size={14} className="shrink-0" />
            <span>Human decision required · confirmation before action</span>
          </div>
          <div className="flex items-center gap-2.5" data-testid="action-bar">
            <Popover open={openPopover === "approve"} onOpenChange={(o) => setOpenPopover(o ? "approve" : null)}>
              <PopoverTrigger asChild>
                <Button data-testid="btn-approve" variant="success" size="sm" disabled={disabled} className="gap-1.5 rounded-lg" style={{ padding: '8px 16px' }}>
                  <Check size={14} strokeWidth={2.5} /> Approve {topCandidateName || ""}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[380px] p-5">
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed mb-4">
                  Confirm <span className="font-semibold text-[var(--text-primary)]">{topCandidateName}</span> as the root cause? The incident will be resolved.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpenPopover(null)}>Cancel</Button>
                  <Button data-testid="confirm-approve" variant="success" size="sm" onClick={() => handleAction("approve")}>Confirm</Button>
                </div>
              </PopoverContent>
            </Popover>

            <Popover open={openPopover === "escalate"} onOpenChange={(o) => setOpenPopover(o ? "escalate" : null)}>
              <PopoverTrigger asChild>
                <Button data-testid="btn-escalate" variant="warning" size="sm" disabled={escalateDisabled} className="gap-1.5 rounded-lg" style={{ padding: '8px 16px' }}>
                  <ArrowUpRight size={14} strokeWidth={2.5} /> Escalate
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[380px] p-5">
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed mb-4">
                  Escalate to a senior engineer for review? Analysis will be preserved.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpenPopover(null)}>Cancel</Button>
                  <Button data-testid="confirm-escalate" variant="warning" size="sm" onClick={() => handleAction("escalate")}>Confirm</Button>
                </div>
              </PopoverContent>
            </Popover>

            <Popover open={openPopover === "reject"} onOpenChange={(o) => setOpenPopover(o ? "reject" : null)}>
              <PopoverTrigger asChild>
                <Button data-testid="btn-reject" variant="danger" size="sm" disabled={disabled} className="gap-1.5 rounded-lg" style={{ padding: '8px 16px' }}>
                  <X size={14} strokeWidth={2.5} /> Reject
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[380px] p-5">
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed mb-4">
                  Reject this analysis? The incident will require re-investigation.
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
