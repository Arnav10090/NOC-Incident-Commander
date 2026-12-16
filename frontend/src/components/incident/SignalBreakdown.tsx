// ABOUTME: Right panel showing composite score, confidence meter, and 6 signal bars.
// ABOUTME: Active signals are emphasized, zero signals recede. Light weight for big numbers.

import type { Candidate } from "../../types/incident";
import { Card } from "../ui/card";
import { Badge } from "../ui/badge";
import { ProgressBar } from "../ui/progress-bar";

const SIGNALS: { key: keyof Candidate["signals"]; label: string; weight: number; hint: (v: number) => string }[] = [
  { key: "coverage", label: "Coverage", weight: 0.30, hint: (v) => `${Math.round(v * 100)}% of alarming devices in failure zone` },
  { key: "precision", label: "Precision", weight: 0.15, hint: () => "Failure zone closely matches alarm pattern" },
  { key: "time_first", label: "Time first", weight: 0.15, hint: () => "This device alarmed first in the storm" },
  { key: "silence", label: "Silence", weight: 0.10, hint: () => "Device expected to alarm but stayed silent" },
  { key: "direct_evidence", label: "Direct Evidence", weight: 0.20, hint: () => "Device has a direct fault alarm" },
  { key: "change_correlation", label: "Change Corr.", weight: 0.10, hint: () => "Recent config/firmware change detected" },
];

function scoreColor(score: number): string {
  if (score >= 0.8) return "var(--success)";
  if (score >= 0.5) return "var(--warning)";
  return "var(--text-muted)";
}

function barColor(value: number): string {
  if (value >= 1.0) return "var(--success)";
  if (value >= 0.5) return "var(--info)";
  if (value > 0) return "var(--warning)";
  return "transparent";
}

function confColor(c: number): string {
  if (c >= 0.7) return "var(--success)";
  if (c >= 0.4) return "var(--warning)";
  return "var(--critical)";
}

interface Props {
  candidate: Candidate | null;
}

export default function SignalBreakdown({ candidate }: Props) {
  if (!candidate) {
    return (
      <Card data-testid="signal-breakdown" className="w-[360px] min-w-[360px] flex items-center justify-center text-[var(--text-muted)] text-[13px] rounded-lg">
        Select a candidate
      </Card>
    );
  }

  return (
    <Card data-testid="signal-breakdown" className="w-[360px] min-w-[360px] flex flex-col rounded-lg">
      {/* Composite score */}
      <div className="px-6 pt-6 pb-5 text-center border-b border-[var(--border-default)]">
        <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] mb-3">
          Composite Score
        </div>
        <div
          className="font-mono text-[48px] font-light leading-none tracking-[-0.03em]"
          style={{ color: scoreColor(candidate.score), fontVariantNumeric: "tabular-nums" }}
        >
          {candidate.score.toFixed(4)}
        </div>

        <div className="mt-5">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Confidence
            </span>
            <span
              className="font-mono text-[14px] font-medium tracking-[-0.01em]"
              style={{ color: confColor(candidate.confidence), fontVariantNumeric: "tabular-nums" }}
            >
              {(candidate.confidence * 100).toFixed(1)}%
            </span>
          </div>
          <ProgressBar value={candidate.confidence} color={confColor(candidate.confidence)} height={5} />
        </div>

        <div className="mt-3 font-mono text-[9px] text-[var(--text-muted)] tracking-[0.03em] leading-relaxed opacity-60">
          Score = 0.30·C + 0.15·P + 0.15·T + 0.10·S + 0.20·E + 0.10·K
        </div>
      </div>

      {/* Signal bars */}
      <div className="flex-1 flex flex-col px-6 py-5">
        <div className="flex justify-between items-center mb-5">
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">Signals</span>
          <Badge>6</Badge>
        </div>

        <div className="flex-1 flex flex-col justify-between">
          {SIGNALS.map(({ key, label, weight, hint }, i) => {
            const value = candidate.signals[key];
            const isActive = value > 0;
            return (
              <div key={key} className={isActive ? "" : "opacity-50"}>
                {/* Label row */}
                <div className="flex justify-between items-center mb-1.5">
                  <div className="flex items-center gap-2">
                    {isActive && (
                      <div className="w-1.5 h-1.5 rounded-full" style={{ background: barColor(value) }} />
                    )}
                    <span className={`text-[13px] ${isActive ? "font-semibold text-[var(--text-primary)]" : "font-normal text-[var(--text-secondary)]"}`}>
                      {label}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)] bg-[var(--bg-overlay)] px-1.5 py-0.5 rounded">
                      ×{weight.toFixed(2)}
                    </span>
                  </div>
                  <span
                    className="font-mono text-[15px] font-medium tabular-nums"
                    style={{ color: isActive ? "var(--text-primary)" : "var(--text-muted)" }}
                  >
                    {value.toFixed(2)}
                  </span>
                </div>

                {/* Bar */}
                <ProgressBar value={value} color={barColor(value)} height={isActive ? 10 : 6} delay={i * 0.08} className="rounded-md" />

                {/* Hint */}
                <div className="mt-1.5 min-h-[16px]">
                  {isActive ? (
                    <div className="text-[12px] text-[var(--text-secondary)] leading-[1.5]">{hint(value)}</div>
                  ) : (
                    <div className="text-[11px] text-[var(--text-muted)] italic">No signal detected</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
