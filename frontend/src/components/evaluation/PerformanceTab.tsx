// ABOUTME: Performance tab showing KPI row, accuracy chart, calibration curve, matrix, and baselines.
// ABOUTME: Fetches evaluation summary data and distributes it to child chart components.

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { EvalSummary, Scenario } from "../../types/scenario";
import { evaluationApi, scenariosApi } from "../../lib/api";
import { useScenarioResults } from "../../hooks/useScenarioResults";
import AccuracyChart from "./AccuracyChart";
import CalibrationCurve from "./CalibrationCurve";
import ResultsMatrix from "./ResultsMatrix";
import BaselineTable from "./BaselineTable";

const TARGETS = {
  top1: 0.85,
  top3: 0.95,
  mrr: 0.85,
};

function KpiCard({
  label,
  value,
  format,
  target,
}: {
  label: string;
  value: number | null;
  format: "percent" | "decimal" | "ms";
  target?: number;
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

  const meetsTarget =
    target !== undefined && value !== null && value >= target;
  const targetDisplay =
    target !== undefined
      ? format === "percent"
        ? `${(target * 100).toFixed(0)}%`
        : target.toFixed(2)
      : null;

  return (
    <div
      style={{
        flex: 1,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
        padding: "16px 20px",
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "var(--text-muted)",
        }}
      >
        {label}
      </span>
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
      </div>
      {targetDisplay && (
        <span
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
          }}
        >
          target {targetDisplay}
        </span>
      )}
    </div>
  );
}

export default function PerformanceTab() {
  const [summary, setSummary] = useState<EvalSummary | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { results } = useScenarioResults();

  useEffect(() => {
    Promise.allSettled([
      evaluationApi.summary(),
      scenariosApi.list(),
    ]).then(([summaryRes, scenariosRes]) => {
      if (summaryRes.status === "fulfilled") setSummary(summaryRes.value);
      if (scenariosRes.status === "fulfilled")
        setScenarios(scenariosRes.value);
      if (
        summaryRes.status === "rejected" &&
        scenariosRes.status === "rejected"
      ) {
        setError("Failed to load evaluation data");
      }
      setLoading(false);
    });
  }, []);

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
                height: 90,
                background: "var(--bg-surface)",
                borderRadius: 4,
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
        gap: 20,
        overflowY: "auto",
        flex: 1,
      }}
    >
      {error && (
        <div
          style={{
            padding: "8px 16px",
            background: "var(--critical-muted)",
            border: "1px solid var(--critical)",
            borderRadius: 4,
            color: "var(--critical)",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {/* KPI row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 12,
        }}
      >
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
        />
      </div>

      {/* Charts row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
        }}
      >
        <AccuracyChart data={summary} />
        <CalibrationCurve
          buckets={summary?.calibration_buckets ?? []}
        />
      </div>

      {/* Matrix + baseline row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
        }}
      >
        <ResultsMatrix scenarios={scenarios} results={results} />
        <BaselineTable data={summary} />
      </div>
    </motion.div>
  );
}
