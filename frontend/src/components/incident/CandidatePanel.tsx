// ABOUTME: Ranked list of root-cause candidates with compact rows, filter, sort.
// ABOUTME: Flex-column layout with internal scroll; auto-scrolls selected row into view.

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
  incidentStatus?: string;
}

function statusDotColor(status?: string): string {
  switch (status) {
    case "approved": return "var(--success)";
    case "awaiting_approval": return "var(--warning)";
    case "escalated": return "var(--warning)";
    case "rejected": return "var(--critical)";
    default: return "var(--critical)";
  }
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

export default function CandidatePanel({ candidates, selectedId, onSelect, className, incidentStatus }: Props) {
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("score");
  const listRef = useRef<HTMLDivElement>(null);
  const selectedRowRef = useRef<HTMLDivElement>(null);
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
      const rowHeight = 52;
      const first = Math.floor(scrollTop / rowHeight) + 1;
      const visible = Math.floor(clientHeight / rowHeight);
      setVisibleRange({ first, last: Math.min(first + visible - 1, filtered.length) });
    }
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [filtered.length]);

  useEffect(() => {
    if (selectedRowRef.current) {
      selectedRowRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedId]);

  return (
    <div
      data-testid="candidate-panel"
      className={cn(
        "flex flex-col rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)]/25 overflow-hidden",
        className,
      )}
      style={{ minHeight: 0, height: "100%" }}
    >
      {/* Header */}
      <div className="shrink-0 px-4 pt-4 pb-2">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">RCA candidates</h2>
          <span className="font-mono text-[12px] text-[var(--text-secondary)] tabular-nums border border-[var(--border-hover)] rounded-md w-[32px] h-[24px] inline-flex items-center justify-center">
            {candidates.length}
          </span>
        </div>
        <p className="text-[10px] text-[var(--text-muted)]">Ranked by evidence · composite score</p>
      </div>

      {/* Filter / Sort */}
      <div
        className="shrink-0 flex items-center justify-between gap-2 px-4 border-t border-b border-[var(--border-hover)]"
        style={{ minHeight: 40 }}
      >
        <div className="relative">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="appearance-none bg-transparent text-[var(--text-secondary)] text-[12px] rounded-md border border-[var(--border-hover)] cursor-pointer focus:outline-none focus:border-[var(--info)]/50"
            style={{ padding: "6px 32px 6px 10px" }}
          >
            {deviceTypes.map((t) => (
              <option key={t} value={t} className="bg-[#0f1729] text-[#c9d1d9]">{DEVICE_TYPE_LABELS[t] || t}</option>
            ))}
          </select>
          <ChevronDown size={12} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)" }} className="text-[var(--text-muted)] pointer-events-none" />
        </div>
        <span className="text-[11px] text-[var(--text-muted)] font-medium">Score ↓</span>
      </div>

      {/* Candidate list — sole scroll region */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-2" style={{ minHeight: 0 }}>
        {filtered.map((c, i) => {
          const isSelected = c.device_id === selectedId;
          return (
            <motion.div
              key={c.device_id}
              ref={isSelected ? selectedRowRef : undefined}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.12, delay: i * 0.01 }}
              data-testid={`candidate-${c.device_id}`}
              onClick={() => onSelect(c.device_id)}
              className={cn(
                "cursor-pointer transition-all duration-150 rounded-lg mb-1.5",
                isSelected
                  ? "bg-[var(--info-muted)] border border-[var(--info)]/30 px-3 py-2.5"
                  : "bg-[var(--bg-overlay)]/60 border border-[var(--border-default)]/30 hover:bg-[var(--bg-overlay)] hover:border-[var(--border-hover)]/40 px-3 py-2.5",
              )}
            >
              <div className="flex items-center gap-3">
                {/* Rank badge */}
                <div className={cn(
                  "w-[28px] h-[28px] rounded-md flex items-center justify-center shrink-0 font-mono text-[11px] font-bold tabular-nums",
                  isSelected
                    ? "bg-[var(--info)] text-white"
                    : "bg-[var(--bg-overlay)] text-[var(--text-secondary)] border border-[var(--border-default)]/40",
                )}>
                  {String(c.rank).padStart(2, "0")}
                </div>

                {/* Device info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <div className="w-[6px] h-[6px] rounded-full shrink-0" style={{ background: statusDotColor(incidentStatus) }} />
                    <span className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                      {c.device_name}
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] mt-0.5 ml-[13px] capitalize">
                    {c.device_type.replace(/_/g, " ")}
                  </div>
                </div>

                {/* Score + bar */}
                <div className="text-right shrink-0 w-[60px]">
                  <div className="font-mono text-[13px] font-bold tabular-nums" style={{ color: scoreColor(c.score) }}>
                    {c.score.toFixed(4)}
                  </div>
                  <div className="w-full h-[3px] rounded-full bg-[var(--bg-overlay)] mt-1">
                    <div
                      className="h-full rounded-full bg-[var(--info)] transition-all duration-300"
                      style={{ width: `${Math.min(c.score * 100, 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
        {filtered.length === 0 && (
          <div className="px-4 py-8 text-center text-[11px] text-[var(--text-muted)]">
            No candidates match the filter.
          </div>
        )}
      </div>

      {/* Scroll indicator */}
      <div className="shrink-0 pt-2 pb-3 px-4 border-t border-[var(--border-hover)]">
        <div className="w-full h-[2px] rounded-full bg-[var(--bg-overlay)] mb-1.5">
          <div
            className="h-full rounded-full bg-[var(--info)] transition-all duration-150"
            style={{ width: `${Math.max(scrollProgress * 100, 5)}%` }}
          />
        </div>
        <div className="text-[9px] text-[var(--text-muted)] text-center">
          {filtered.length} candidates · scroll for more
        </div>
      </div>
    </div>
  );
}
