// ABOUTME: Ranked list of root-cause candidates with rank badges, filter, sort.
// ABOUTME: Selected candidate visually distinct. Scroll indicator at bottom.

import { useState, useMemo, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { motion } from "framer-motion";
import type { Candidate } from "../../types/incident";
import { cn } from "../../lib/utils";

interface Props {
  candidates: Candidate[];
  selectedId: string | null;
  onSelect: (deviceId: string) => void;
  className?: string;
}

function scoreColor(score: number): string {
  if (score >= 0.8) return "var(--success)";
  if (score >= 0.5) return "var(--warning)";
  return "var(--text-muted)";
}

const DEVICE_TYPE_LABELS: Record<string, string> = {
  all: "All device types",
  router: "Router",
  switch: "Switch",
  olt: "OLT",
  server: "Server",
  power_feed: "Power feed",
  duct: "Duct",
};

type SortKey = "score" | "name" | "type";

export default function CandidatePanel({ candidates, selectedId, onSelect, className }: Props) {
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("score");
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [visibleRange, setVisibleRange] = useState({ first: 1, last: 5 });

  const filtered = useMemo(() => {
    let list = candidates;
    if (typeFilter !== "all") {
      list = list.filter((c) => c.device_type === typeFilter);
    }
    if (sortBy === "name") {
      list = [...list].sort((a, b) => a.device_name.localeCompare(b.device_name));
    } else if (sortBy === "type") {
      list = [...list].sort((a, b) => a.device_type.localeCompare(b.device_type));
    }
    return list;
  }, [candidates, typeFilter, sortBy]);

  const deviceTypes = useMemo(() => {
    const types = new Set(candidates.map((c) => c.device_type));
    return ["all", ...Array.from(types)] as string[];
  }, [candidates]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    function onScroll() {
      if (!el) return;
      const { scrollTop, scrollHeight, clientHeight } = el;
      const maxScroll = scrollHeight - clientHeight;
      setScrollProgress(maxScroll > 0 ? scrollTop / maxScroll : 0);
      const rowHeight = 72;
      const first = Math.floor(scrollTop / rowHeight) + 1;
      const visible = Math.floor(clientHeight / rowHeight);
      setVisibleRange({ first, last: Math.min(first + visible - 1, filtered.length) });
    }
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [filtered.length]);

  return (
    <div
      data-testid="candidate-panel"
      className={cn(
        "flex flex-col rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)]/25 overflow-hidden px-8 pt-8 pb-6",
        className,
      )}
    >
      {/* ── Header ── */}
      <div className="shrink-0 pb-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[15px] font-bold text-[var(--text-primary)]">RCA candidates</h2>
          <span className="font-mono text-[13px] text-[var(--text-secondary)] tabular-nums border border-[var(--border-hover)] rounded-md w-[40px] h-[32px] inline-flex items-center justify-center">
            {candidates.length}
          </span>
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">Ranked by evidence · composite score</p>
      </div>

      {/* ── Filter / Sort ── */}
      <div className="flex items-center justify-between gap-3 border-t border-b border-[var(--border-hover)]" style={{ minHeight: '58px' }}>
        <div className="relative">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="appearance-none bg-transparent text-[var(--text-secondary)] text-[13px] rounded-md border border-[var(--border-hover)] cursor-pointer focus:outline-none focus:border-[var(--info)]/50"
            style={{ padding: '12px 48px 12px 20px' }}
          >
            {deviceTypes.map((t) => (
              <option key={t} value={t} className="bg-[#0f1729] text-[#c9d1d9]">{DEVICE_TYPE_LABELS[t] || t}</option>
            ))}
          </select>
          <ChevronDown size={14} style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)' }} className="text-[var(--text-muted)] pointer-events-none" />
        </div>
        <span className="text-[12px] text-[var(--text-muted)] font-medium">Score ↓</span>
      </div>

      {/* ── Candidate list ── */}
      <div ref={listRef} className="flex-1 overflow-auto pt-6 pb-3 -mx-1">
        {filtered.map((c, i) => {
          const isSelected = c.device_id === selectedId;
          return (
            <motion.div
              key={c.device_id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.15, delay: i * 0.02 }}
              data-testid={`candidate-${c.device_id}`}
              onClick={() => onSelect(c.device_id)}
              className={cn(
                "cursor-pointer transition-all duration-150 mx-1 rounded-lg mb-3",
                isSelected
                  ? "bg-[var(--info-muted)] border border-[var(--info)]/30 px-7 py-6"
                  : "bg-[var(--bg-overlay)]/60 border border-[var(--border-default)]/30 hover:bg-[var(--bg-overlay)] hover:border-[var(--border-hover)]/40 px-7 py-6",
              )}
            >
              <div className="flex items-center gap-4">
                {/* Rank badge */}
                <div className={cn(
                  "w-[34px] h-[34px] rounded-lg flex items-center justify-center shrink-0 font-mono text-[12px] font-bold tabular-nums",
                  isSelected
                    ? "bg-[var(--info)] text-white"
                    : "bg-[var(--bg-overlay)] text-[var(--text-secondary)] border border-[var(--border-default)]/40",
                )}>
                  {String(c.rank).padStart(2, "0")}
                </div>

                {/* Device info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="w-[7px] h-[7px] rounded-full bg-[var(--critical)] shrink-0" />
                    <span className={cn(
                      "text-[14px] font-bold truncate",
                      isSelected ? "text-[var(--text-primary)]" : "text-[var(--text-primary)]",
                    )}>
                      {c.device_name}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1 ml-[15px] capitalize">
                    {c.device_type.replace(/_/g, " ")}
                    {isSelected && " · selected candidate"}
                  </div>
                </div>

                {/* Score */}
                <div className="text-right shrink-0">
                  <div className="font-mono text-[15px] font-bold tabular-nums" style={{ color: scoreColor(c.score) }}>
                    {c.score.toFixed(4)}
                  </div>
                  <div className="text-[9px] text-[var(--text-muted)] mt-0.5 font-medium">score</div>
                </div>
              </div>
            </motion.div>
          );
        })}
        {filtered.length === 0 && (
          <div className="px-6 py-10 text-center text-[12px] text-[var(--text-muted)]">
            No candidates match the filter.
          </div>
        )}
      </div>

      {/* ── Scroll indicator ── */}
      <div className="pt-3 border-t border-[var(--border-hover)]">
        <div className="w-full h-[3px] rounded-full bg-[var(--bg-overlay)] mb-2.5">
          <div
            className="h-full rounded-full bg-[var(--info)] transition-all duration-150"
            style={{ width: `${Math.max(scrollProgress * 100, 5)}%` }}
          />
        </div>
        <div className="text-[10px] text-[var(--text-muted)] text-center">
          Showing {visibleRange.first}–{visibleRange.last} of {filtered.length} candidates · scroll to explore
        </div>
      </div>
    </div>
  );
}
