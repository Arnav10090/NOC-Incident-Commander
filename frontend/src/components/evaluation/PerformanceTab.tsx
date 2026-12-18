// ABOUTME: Performance tab with KPI cards (delta badges, progress bars), charts, matrix, baselines.
// ABOUTME: Receives data from parent Evaluation page; adds "Needs attention" section for failing scenarios.

import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Info, ArrowUp } from "lucide-react";
import type { EvalSummary, Scenario, ScenarioResult } from "../../types/scenario";
import AccuracyChart from "./AccuracyChart";
import CalibrationCurve from "./CalibrationCurve";
import ResultsMatrix from "./ResultsMatrix";
import BaselineTable from "./BaselineTable";

const TARGETS = {
  top1: 0.85,
  top3: 0.95,
  mrr: 0.85,
};

const CATEGORY_LABELS: Record<string, string> = {
  single_fault: "Single Fault",
  multi_fault: "Multi-Fault",
  silent_failure: "Silent Failure",
  maintenance_decoy: "Maint. Decoy",
  backup_path: "Backup Path",
  shared_risk: "Shared Risk",
  cascading: "Cascading",
  ambiguous: "Ambiguous",
};

function KpiCard({
  label,
  value,
  format,
  target,
  noTarget,
}: {
  label: string;
  value: number | null;
  format: "percent" | "decimal" | "ms";
  target?: number;
  noTarget?: boolean;
}) {
  let display: string;
  if (value === null || value === undefined) {
    display = "—";
  } else if (format === "percent") {
    display = `${(value * 100).toFixed(1)}%`;
  } else if (format === "ms") {
    display = `${value.toFixed(0)}ms`;
  } else {
    display = value.toFixed(3);
  }

  const meetsTarget = target !== undefined && value !== null && value >= target;

  let deltaText = "";
  let deltaPositive = false;
  if (target !== undefined && value !== null) {
    if (format === "percent") {
      const pts = (value - target) * 100;
      deltaText = `${pts >= 0 ? "+" : ""}${pts.toFixed(1)} pts`;
      deltaPositive = pts >= 0;
    } else if (format === "decimal") {
      const diff = value - target;
      deltaText = `${diff >= 0 ? "+" : ""}${diff.toFixed(3)}`;
      deltaPositive = diff >= 0;
    }
  }

  const targetDisplay = target !== undefined
    ? format === "percent" ? `${(target * 100).toFixed(0)}%` : target.toFixed(2)
    : null;

  const progressPct = target !== undefined && value !== null
    ? Math.min((value / target) * 100, 100)
    : 0;

  return (
    <div
      style={{
        flex: 1,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 12,
        padding: "14px 18px",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        position: "relative",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--text-muted)",
          }}
        >
          {label}
        </span>
        {deltaText && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              fontFamily: "'JetBrains Mono', monospace",
              padding: "2px 8px",
              borderRadius: 6,
              background: deltaPositive ? "var(--success-muted)" : "var(--critical-muted)",
              color: deltaPositive ? "var(--success)" : "var(--critical)",
              display: "flex",
              alignItems: "center",
              gap: 3,
            }}
          >
            {deltaPositive && <ArrowUp size={10} />}
            {deltaText}
          </span>
        )}
        {noTarget && (
          <span
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              gap: 3,
            }}
          >
            <Info size={11} /> info
          </span>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <AnimatePresence mode="popLayout">
          <motion.span
            key={display}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 32,
              fontWeight: 600,
              lineHeight: 1,
              fontFeatureSettings: "'tnum'",
              color:
                value === null
                  ? "var(--text-muted)"
                  : meetsTarget
                    ? "var(--success)"
                    : target !== undefined
                      ? "var(--critical)"
                      : "var(--text-primary)",
            }}
          >
            {display}
          </motion.span>
        </AnimatePresence>
        {targetDisplay && (
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>target {targetDisplay}</span>
        )}
        {noTarget && (
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>no target set</span>
        )}
      </div>

      {target !== undefined && (
        <div style={{ width: "100%", height: 4, borderRadius: 2, background: "var(--bg-overlay)", marginTop: 2 }}>
          <div
            style={{
              height: "100%",
              borderRadius: 2,
              width: `${progressPct}%`,
              background: meetsTarget ? "var(--success)" : "var(--warning)",
              transition: "width 0.5s ease",
            }}
          />
        </div>
      )}
    </div>
  );
}

function NeedsAttention({
  scenarios,
  results,
}: {
  scenarios: Scenario[];
  results: Map<string, ScenarioResult>;
}) {
  const failing = scenarios.filter((s) => {
    const r = results.get(s.id);
    return r && !r.top1_match;
  });

  return (
    <div
      style={{
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 12,
        padding: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          Needs attention
        </span>
        {failing.length > 0 && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              fontFamily: "'JetBrains Mono', monospace",
              padding: "2px 10px",
              borderRadius: 10,
              background: "var(--critical-muted)",
              color: "var(--critical)",
            }}
          >
            {failing.length} failing
          </span>
        )}
      </div>

      {failing.length === 0 ? (
        <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 0" }}>
          All scenarios passing
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {failing.map((s) => (
            <div
              key={s.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--critical-muted)",
                border: "1px solid rgba(239,68,68,0.15)",
              }}
            >
              <AlertTriangle size={14} style={{ color: "var(--critical)", flexShrink: 0, marginTop: 2 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", color: "var(--critical)", marginRight: 6 }}>
                    {s.id.toUpperCase()}
                  </span>
                  {s.name.replace(/^[A-Z]+-\d+:\s*/, "")}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                  {CATEGORY_LABELS[s.category] || s.category} · missed in Top-1 and Top-3
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface Props {
  summary: EvalSummary | null;
  scenarios: Scenario[];
  results: Map<string, ScenarioResult>;
  loading: boolean;
}

export default function PerformanceTab({ summary, scenarios, results, loading }: Props) {
  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 12,
            marginBottom: 24,
          }}
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              style={{
                height: 110,
                background: "var(--bg-surface)",
                borderRadius: 12,
                animation: "pulse 1.5s ease-in-out infinite",
                animationDelay: `${i * 0.2}s`,
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        padding: 24,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        overflowY: "auto",
        flex: 1,
      }}
    >
      {/* KPI row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        <KpiCard
          label="Top-1 Accuracy"
          value={summary?.top1_accuracy ?? null}
          format="percent"
          target={TARGETS.top1}
        />
        <KpiCard
          label="Top-3 Accuracy"
          value={summary?.top3_accuracy ?? null}
          format="percent"
          target={TARGETS.top3}
        />
        <KpiCard
          label="Mean MRR"
          value={summary?.mean_mrr ?? null}
          format="decimal"
          target={TARGETS.mrr}
        />
        <KpiCard
          label="Mean MTTR"
          value={summary?.mean_mttr_ms ?? null}
          format="ms"
          noTarget
        />
      </div>

      {/* Charts row */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <AccuracyChart data={summary} />
        <CalibrationCurve buckets={summary?.calibration_buckets ?? []} />
      </div>

      {/* Matrix + right column (baseline + needs attention) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <ResultsMatrix scenarios={scenarios} results={results} />
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <BaselineTable data={summary} />
          <NeedsAttention scenarios={scenarios} results={results} />
        </div>
      </div>
    </motion.div>
  );
}
