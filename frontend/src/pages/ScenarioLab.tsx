// ABOUTME: Scenario Lab page — visual test runner for root-cause engine scenarios.
// ABOUTME: Split layout with scenario list (left) and detail/results panel (right).

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Play } from "lucide-react";
import type { Scenario } from "../types/scenario";
import { scenariosApi } from "../lib/api";
import { useScenarioResults } from "../hooks/useScenarioResults";
import ScenarioList from "../components/scenario-lab/ScenarioList";
import ScenarioDetail from "../components/scenario-lab/ScenarioDetail";
import RunAllProgress from "../components/scenario-lab/RunAllProgress";

export default function ScenarioLab() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runAllRunning, setRunAllRunning] = useState(false);
  const [runAllComplete, setRunAllComplete] = useState(false);
  const [runAllSummary, setRunAllSummary] = useState<{
    passed: number;
    partial: number;
    failed: number;
  } | null>(null);

  const { results, updateOne, updateBatch } = useScenarioResults();

  useEffect(() => {
    scenariosApi
      .list()
      .then((data) => {
        setScenarios(data);
        if (data.length > 0 && !selectedId) {
          setSelectedId(data[0].id);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load scenarios");
      })
      .finally(() => setLoading(false));
  }, []);

  const handleRunAll = async () => {
    setRunAllRunning(true);
    setRunAllComplete(false);
    setRunAllSummary(null);
    setError(null);
    try {
      const allResults = await scenariosApi.runAll();
      let passed = 0;
      let partial = 0;
      let failed = 0;
      for (const r of allResults) {
        if (r.top1_match) passed++;
        else if (r.top3_match) partial++;
        else failed++;
      }
      updateBatch(allResults);
      setRunAllSummary({ passed, partial, failed });
      setRunAllComplete(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run all failed");
    } finally {
      setRunAllRunning(false);
    }
  };

  const selectedScenario =
    scenarios.find((s) => s.id === selectedId) || null;
  const selectedResult = selectedId ? results.get(selectedId) || null : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-deepest)",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "16px 24px 12px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid var(--border-default)",
          flexShrink: 0,
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 20,
              fontWeight: 600,
              color: "var(--text-primary)",
              margin: 0,
            }}
          >
            Scenario Lab
          </h1>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {scenarios.length} test scenarios
            {results.size > 0 && ` — ${results.size} executed`}
          </span>
        </div>
        <button
          onClick={handleRunAll}
          disabled={runAllRunning || loading}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 20px",
            background:
              runAllRunning || loading ? "var(--bg-overlay)" : "var(--info)",
            color:
              runAllRunning || loading
                ? "var(--text-muted)"
                : "var(--text-inverse)",
            border: "none",
            borderRadius: 4,
            fontSize: 13,
            fontWeight: 600,
            cursor: runAllRunning || loading ? "not-allowed" : "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <Play size={14} />
          {runAllRunning ? "Running..." : "Run All"}
        </button>
      </div>

      {/* Progress bar */}
      <div style={{ padding: "0 24px" }}>
        <RunAllProgress
          running={runAllRunning}
          complete={runAllComplete}
          summary={runAllSummary || undefined}
        />
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            margin: "0 24px 8px",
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

      {/* Main content */}
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <ScenarioList
          scenarios={scenarios}
          results={results}
          selectedId={selectedId}
          onSelect={setSelectedId}
          loading={loading}
        />
        <ScenarioDetail
          scenario={selectedScenario}
          result={selectedResult}
          onResultUpdate={updateOne}
        />
      </div>
    </motion.div>
  );
}
