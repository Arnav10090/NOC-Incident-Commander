// ABOUTME: Incidents list page — paginated table with status filter tabs.
// ABOUTME: Routes to /incidents, clicking a row navigates to /incidents/:id.

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Shield, Clock, CheckCircle, AlertTriangle, XCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { useIncidentList } from "../hooks/useIncident";
import type { IncidentStatus } from "../types/incident";
import { relativeTime, cn } from "../lib/utils";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";

const FILTERS: { label: string; value: string | undefined }[] = [
  { label: "All", value: undefined },
  { label: "Awaiting Approval", value: "awaiting_approval" },
  { label: "Escalated", value: "escalated" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
];

function statusBadge(status: IncidentStatus) {
  const map: Record<string, { variant: "info" | "warning" | "success" | "critical"; icon: React.ReactNode; label: string }> = {
    investigating: { variant: "info", icon: <Clock size={11} />, label: "ANALYZING" },
    awaiting_approval: { variant: "warning", icon: <Clock size={11} />, label: "AWAITING APPROVAL" },
    escalated: { variant: "warning", icon: <AlertTriangle size={11} />, label: "ESCALATED" },
    approved: { variant: "success", icon: <CheckCircle size={11} />, label: "APPROVED" },
    rejected: { variant: "critical", icon: <XCircle size={11} />, label: "REJECTED" },
  };
  const s = map[status] || map.investigating;
  return <Badge variant={s.variant} icon={s.icon}>{s.label}</Badge>;
}

function scoreColor(score: number): string {
  if (score >= 0.8) return "var(--success)";
  if (score >= 0.5) return "var(--warning)";
  return "var(--text-secondary)";
}

export default function IncidentList() {
  const [filter, setFilter] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(0);
  const { incidents: allIncidents, loading: allLoading } = useIncidentList(undefined);
  const { incidents, loading, error } = useIncidentList(filter);
  const navigate = useNavigate();
  const tableRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState(30);

  const measurePageSize = useCallback(() => {
    const container = tableRef.current;
    if (!container) return;
    const firstRow = container.querySelector("tbody tr");
    if (!firstRow) return;
    const rowHeight = firstRow.getBoundingClientRect().height;
    if (rowHeight === 0) return;
    const theadHeight = container.querySelector("thead")?.getBoundingClientRect().height ?? 0;
    const availableHeight = container.clientHeight - theadHeight;
    setPageSize(Math.max(10, Math.floor(availableHeight / rowHeight)));
  }, []);

  useEffect(() => {
    measurePageSize();
    const observer = new ResizeObserver(measurePageSize);
    if (tableRef.current) observer.observe(tableRef.current);
    return () => observer.disconnect();
  }, [measurePageSize, loading]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const inc of allIncidents) {
      c[inc.status] = (c[inc.status] || 0) + 1;
    }
    return c;
  }, [allIncidents]);

  const totalPages = Math.max(1, Math.ceil(incidents.length / pageSize));
  const paged = useMemo(
    () => incidents.slice(page * pageSize, (page + 1) * pageSize),
    [incidents, page, pageSize],
  );

  function changePage(p: number) {
    setPage(Math.max(0, Math.min(p, totalPages - 1)));
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="h-screen flex flex-col bg-[var(--bg-deepest)] overflow-hidden"
    >
      {/* Header + Filter tabs — compact */}
      <div className="px-6 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <Shield size={18} className="text-[var(--info)]" />
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">Incidents</h1>
          </div>
          <div className="h-5 w-px bg-[var(--border-default)]" />
          <div className="flex items-center gap-2">
        {FILTERS.map((f) => {
          const isActive = filter === f.value;
          const count = f.value ? (counts[f.value] ?? 0) : allIncidents.length;
          return (
            <button
              key={f.label}
              onClick={() => { setFilter(f.value); setPage(0); }}
              data-testid={`filter-${f.value || "all"}`}
              className={cn(
                "h-8 px-3.5 rounded-lg text-[12px] cursor-pointer transition-all duration-150 flex items-center gap-2 border",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--info)]",
                isActive
                  ? "border-[var(--text-muted)] bg-[var(--bg-overlay)] text-[var(--text-primary)] font-medium"
                  : "border-[var(--border-default)] bg-transparent text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text-secondary)]",
              )}
            >
              {f.label}
              <span className={cn(
                "text-[10px] font-semibold tabular-nums bg-[var(--bg-surface)] px-1.5 py-0.5 rounded min-w-[20px] text-center",
                isActive ? "text-[var(--text-secondary)] bg-[var(--bg-base)]" : "text-[var(--text-muted)]",
              )}>
                {count}
              </span>
            </button>
          );
        })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)] animate-pulse" />
          <span className="text-[10px] font-mono text-[var(--text-muted)] tracking-wider">CONNECTED</span>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mx-6 mb-2 px-4 py-2.5 bg-[var(--critical-muted)] border border-[var(--critical)] rounded-md text-[var(--critical)] text-[13px]">
          {error}
        </div>
      )}

      {/* Table */}
      <div ref={tableRef} className="flex-1 mx-6 overflow-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)]">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-default)]">
              {["INCIDENT ID", "STATUS", "TOP CANDIDATE", "SCORE", "ALARMS", "DEVICES", "TIME"].map((h) => (
                <th
                  key={h}
                  className="px-5 py-3 text-left text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase bg-[var(--bg-surface)] sticky top-0 z-[1] first:rounded-tl-lg last:rounded-tr-lg"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && !incidents.length ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-b border-[var(--border-default)]">
                  {Array.from({ length: 7 }).map((_, j) => (
                    <td key={j} className="px-5 py-4">
                      <div
                        className="h-3 bg-[var(--bg-overlay)] rounded animate-pulse"
                        style={{ width: [120, 110, 90, 60, 40, 40, 60][j] }}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : paged.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-16 text-center text-[var(--text-muted)] text-sm">
                  No incidents found
                </td>
              </tr>
            ) : (
              paged.map((inc, i) => (
                <motion.tr
                  key={inc.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.15, delay: i * 0.02 }}
                  data-testid={`incident-row-${inc.id}`}
                  onClick={() => navigate(`/incidents/${inc.id}`)}
                  className="border-b border-[var(--border-default)] cursor-pointer transition-colors duration-150 hover:bg-[var(--bg-surface)] group"
                >
                  <td className="px-5 py-[14px]">
                    <span className="font-mono text-[13px] text-[var(--text-primary)] group-hover:text-[var(--info)] transition-colors">
                      INC-{inc.id.slice(0, 8)}
                    </span>
                  </td>
                  <td className="px-5 py-[14px]">{statusBadge(inc.status)}</td>
                  <td className="px-5 py-[14px]">
                    {inc.top_candidate ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-[var(--text-primary)]">
                          {inc.top_candidate.device_name}
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.04em] text-[var(--text-muted)] bg-[var(--bg-overlay)] px-1.5 py-0.5 rounded">
                          {inc.top_candidate.device_type}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[var(--text-muted)] text-[13px]">—</span>
                    )}
                  </td>
                  <td className="px-5 py-[14px]">
                    {inc.top_candidate ? (
                      <span className="font-mono text-[13px] font-semibold" style={{ color: scoreColor(inc.top_candidate.score) }}>
                        {inc.top_candidate.score.toFixed(4)}
                      </span>
                    ) : (
                      <span className="text-[var(--text-secondary)]">—</span>
                    )}
                  </td>
                  <td className="px-5 py-[14px] font-mono text-[13px] text-[var(--text-secondary)] tabular-nums">{inc.alarm_count}</td>
                  <td className="px-5 py-[14px] font-mono text-[13px] text-[var(--text-secondary)] tabular-nums">{inc.affected_device_count}</td>
                  <td className="px-5 py-[14px] font-mono text-[12px] text-[var(--text-secondary)]">{relativeTime(inc.created_at)}</td>
                </motion.tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer: pagination + summary */}
      <div className="px-6 py-2.5 flex justify-between items-center border-t border-[var(--border-default)]">
        <span className="text-[12px] text-[var(--text-muted)]">
          {incidents.length} incident{incidents.length !== 1 ? "s" : ""} · {incidents.reduce((s, i) => s + i.alarm_count, 0)} alarms · {incidents.reduce((s, i) => s + i.affected_device_count, 0)} devices
        </span>

        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => changePage(page - 1)}>
              <ChevronLeft size={14} />
            </Button>
            {Array.from({ length: totalPages }).map((_, i) => (
              <button
                key={i}
                onClick={() => changePage(i)}
                className={cn(
                  "w-8 h-8 rounded-md text-[12px] font-medium transition-all cursor-pointer",
                  i === page
                    ? "bg-[var(--info)] text-white"
                    : "bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]",
                )}
              >
                {i + 1}
              </button>
            ))}
            <Button variant="ghost" size="sm" disabled={page >= totalPages - 1} onClick={() => changePage(page + 1)}>
              <ChevronRight size={14} />
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
