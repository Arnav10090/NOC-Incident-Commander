// ABOUTME: Right panel showing composite score, confidence meter, and 6 signal bars.
// ABOUTME: Full-height layout. Score + confidence hero at top, signals fill remaining space.

import { Info } from "lucide-react";
import type { Candidate } from "../../types/incident";
import { Card } from "../ui/card";
import { ProgressBar } from "../ui/progress-bar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { cn } from "../../lib/utils";

const SIGNALS: { key: keyof Candidate["signals"]; label: string; weight: number; hint: (v: number) => string }[] = [
  { key: "coverage", label: "Coverage", weight: 0.30, hint: (v) => `${Math.round(v * 100)}% of alarming devices fall within this device's failure zone` },
  { key: "precision", label: "Precision", weight: 0.15, hint: () => "How closely the blast radius matches the actual alarm pattern — low false positives" },
  { key: "time_first", label: "Time first", weight: 0.15, hint: () => "This device was the first to alarm in the storm — consistent with being the origin" },
  { key: "silence", label: "Silence", weight: 0.10, hint: () => "Device was expected to alarm based on topology but stayed silent — possible source" },
  { key: "direct_evidence", label: "Direct Evidence", weight: 0.20, hint: () => "Device has a fault alarm (link_down, device_unreachable, power_failure) pointing directly to it" },
  { key: "change_correlation", label: "Change Corr.", weight: 0.10, hint: () => "A config or firmware change was made on this device within 60 minutes before the storm" },
];

function scoreColor(score: number): string {
  if (score >= 0.8) return "var(--success)";
  if (score >= 0.5) return "var(--warning)";
  return "var(--text-secondary)";
}

function barColor(value: number): string {
  if (value >= 1.0) return "var(--success)";
  if (value >= 0.5) return "var(--info)";
  if (value > 0) return "var(--warning)";
  return "var(--border-default)";
}

function confColor(c: number): string {
  if (c >= 0.7) return "var(--success)";
  if (c >= 0.4) return "var(--warning)";
  return "var(--critical)";
}

function InfoTip({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button className="text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors cursor-help p-0 bg-transparent border-none leading-none">
          <Info size={12} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-[240px]">
        <p className="text-[11px] leading-[1.5]">{children}</p>
      </TooltipContent>
    </Tooltip>
  );
}

interface Props {
  candidate: Candidate | null;
}

export default function SignalBreakdown({ candidate }: Props) {
  if (!candidate) {
    return (
      <Card data-testid="signal-breakdown" className="w-[320px] min-w-[320px] h-full flex items-center justify-center text-[var(--text-muted)] text-[13px] rounded">
        Select a candidate
      </Card>
    );
  }

  return (
    <Card data-testid="signal-breakdown" className="w-[320px] min-w-[320px] h-full flex flex-col rounded overflow-hidden">
      <TooltipProvider delayDuration={150}>
        {/* ── Score hero ── */}
        <div className="px-5 pt-4 pb-3 text-center shrink-0">
          <div className="flex items-center justify-center gap-1.5 mb-1.5">
            <span className="text-[9px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Composite Score
            </span>
            <InfoTip>
              <span className="font-semibold text-[var(--text-primary)]">Weighted sum of 6 signals</span>
              <br />
              Score = 0.30·Coverage + 0.15·Precision + 0.15·Time + 0.10·Silence + 0.20·Evidence + 0.10·Change
            </InfoTip>
          </div>
          <div
            className="font-mono text-[36px] font-extralight leading-none tracking-[-0.02em]"
            style={{ color: scoreColor(candidate.score), fontVariantNumeric: "tabular-nums" }}
          >
            {candidate.score.toFixed(4)}
          </div>
        </div>

        {/* ── Confidence ── */}
        <div className="mx-4 mb-3 shrink-0 rounded-lg bg-[var(--bg-overlay)] px-3 py-2.5">
          <div className="flex justify-between items-center mb-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Confidence
              </span>
              <InfoTip>
                <span className="font-semibold text-[var(--text-primary)]">How certain the engine is</span>
                <br />
                Based on score margin between #1 and #2 candidate, signal agreement, and data completeness.
                Below 70% triggers an escalation recommendation.
              </InfoTip>
            </div>
            <span
              className="font-mono text-[12px] font-semibold tabular-nums"
              style={{ color: confColor(candidate.confidence) }}
            >
              {(candidate.confidence * 100).toFixed(1)}%
            </span>
          </div>
          <ProgressBar value={candidate.confidence} color={confColor(candidate.confidence)} height={3} />
        </div>

        {/* ── Signals ── */}
        <div className="flex-1 flex flex-col px-4 pt-2 pb-4 min-h-0">
          <div className="flex-1 flex flex-col gap-4">
            {SIGNALS.map(({ key, label, weight, hint }, i) => {
              const value = candidate.signals[key];
              const isActive = value > 0;

              return (
                <div key={key} className={cn(!isActive && "opacity-40")}>
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-[5px] h-[5px] rounded-full shrink-0"
                        style={{ background: isActive ? barColor(value) : "var(--text-muted)" }}
                      />
                      <span className={cn(
                        "text-[12px]",
                        isActive ? "font-semibold text-[var(--text-primary)]" : "font-medium text-[var(--text-secondary)]",
                      )}>
                        {label}
                      </span>
                      <InfoTip>
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          Weight: {(weight * 100).toFixed(0)}%
                        </span>
                        <br />
                        {hint(value)}
                      </InfoTip>
                    </div>
                    <span
                      className={cn(
                        "font-mono text-[13px] tabular-nums",
                        isActive ? "font-semibold" : "font-normal",
                      )}
                      style={{ color: isActive ? "var(--text-primary)" : "var(--text-secondary)" }}
                    >
                      {value.toFixed(2)}
                    </span>
                  </div>
                  <ProgressBar
                    value={value || 0.01}
                    color={barColor(value)}
                    height={isActive ? 5 : 3}
                    delay={i * 0.06}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </TooltipProvider>
    </Card>
  );
}
