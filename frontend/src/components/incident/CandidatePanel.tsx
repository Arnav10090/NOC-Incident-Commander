// ABOUTME: Left panel showing ranked root-cause candidates with scores and confidence.
// ABOUTME: Top candidate is visually elevated. Uses lighter typography for scores.

import { AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import type { Candidate } from "../../types/incident";
import { Card, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { ProgressBar } from "../ui/progress-bar";
import { cn } from "../../lib/utils";

interface Props {
  candidates: Candidate[];
  selectedId: string | null;
  onSelect: (deviceId: string) => void;
}

function scoreColor(score: number): string {
  if (score >= 0.8) return "var(--success)";
  if (score >= 0.5) return "var(--warning)";
  return "var(--text-muted)";
}

export default function CandidatePanel({ candidates, selectedId, onSelect }: Props) {
  const topCandidate = candidates[0];
  const lowConfidence = topCandidate && topCandidate.confidence < 0.7;

  return (
    <Card data-testid="candidate-panel" className="w-[320px] min-w-[320px] flex flex-col overflow-hidden rounded-lg">
      <CardHeader>
        <CardTitle>Root Cause Candidates</CardTitle>
        <Badge>{candidates.length}</Badge>
      </CardHeader>

      {lowConfidence && (
        <div className="mx-3 mt-2 flex items-center gap-1.5 rounded-lg bg-[var(--warning-muted)] px-3 py-2.5 text-[12px] text-[var(--warning)]">
          <AlertTriangle size={14} />
          Low confidence — escalation recommended
        </div>
      )}

      <div className="flex-1 overflow-auto py-2">
        {candidates.map((c, i) => {
          const isSelected = c.device_id === selectedId;
          const isTop = c.rank === 1;
          return (
            <motion.div
              key={c.device_id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: i * 0.03 }}
              data-testid={`candidate-${c.device_id}`}
              onClick={() => onSelect(c.device_id)}
              className={cn(
                "mx-2 rounded-lg cursor-pointer transition-all duration-150",
                isTop ? "mb-2 p-4" : "mb-0.5 px-3 py-2.5",
                "border-l-[3px]",
                isSelected
                  ? "bg-[var(--info-muted)] border border-[var(--info)]/40 border-l-[var(--info)]"
                  : isTop
                    ? "bg-[var(--bg-surface)] border border-[var(--border-hover)] border-l-[var(--info)] shadow-[0_2px_8px_rgba(0,0,0,0.3)]"
                    : "border border-transparent border-l-transparent hover:bg-[var(--bg-surface)] hover:border-[var(--border-default)]",
              )}
            >
              {isTop && (
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--info)] mb-2">
                  TOP CANDIDATE
                </div>
              )}

              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-2.5">
                  <span
                    className={cn("font-mono min-w-[24px]", isTop ? "text-xl font-light" : "text-base font-light")}
                    style={{ color: isTop ? "var(--info)" : "var(--text-muted)" }}
                  >
                    {c.rank}
                  </span>
                  <div>
                    <div className={cn("font-semibold text-[var(--text-primary)]", isTop ? "text-[16px]" : "text-[14px]")}>
                      {c.device_name}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.04em] text-[var(--text-muted)] mt-0.5">
                      {c.device_type}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={cn("font-mono font-light tabular-nums", isTop ? "text-[20px]" : "text-[15px]")}
                    style={{ color: scoreColor(c.score) }}
                  >
                    {c.score.toFixed(4)}
                  </div>
                  {isTop && c.confidence > 0 && (
                    <div className="flex items-center gap-1 justify-end mt-1">
                      {c.confidence < 0.7 && <AlertTriangle size={10} className="text-[var(--warning)]" />}
                      <span
                        className="font-mono text-[12px] font-medium"
                        style={{ color: c.confidence >= 0.7 ? "var(--success)" : "var(--warning)" }}
                      >
                        {(c.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {isTop && c.confidence > 0 && (
                <ProgressBar
                  value={c.confidence}
                  color={c.confidence >= 0.7 ? "var(--success)" : "var(--warning)"}
                  height={3}
                  className="mt-2.5"
                />
              )}
            </motion.div>
          );
        })}
      </div>
    </Card>
  );
}
