// ABOUTME: Scenario Lab page — visual test runner for root-cause engine scenarios.
// ABOUTME: Header with stats + Run All, left panel scenario list, right panel detail/results.

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Play, Loader2 } from "lucide-react";
import type { Scenario } from "../types/scenario";
import { scenariosApi } from "../lib/api";
import { useScenarioResults } from "../hooks/useScenarioResults";
import ScenarioList from "../components/scenario-lab/ScenarioList";
import ScenarioDetail from "../components/scenario-lab/ScenarioDetail";

export default function ScenarioLab() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runAllRunning, setRunAllRunning] = useState(false);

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
    setError(null);
    try {
      const allResults = await scenariosApi.runAll();
      updateBatch(allResults);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run all failed");
    } finally {
      setRunAllRunning(false);
    }
  };

  const handleNavigate = useCallback(
    (direction: "prev" | "next") => {
      if (!selectedId || scenarios.length === 0) return;
      const idx = scenarios.findIndex((s) => s.id === selectedId);
      if (idx === -1) return;
      const newIdx = direction === "prev" ? Math.max(0, idx - 1) : Math.min(scenarios.length - 1, idx + 1);
      setSelectedId(scenarios[newIdx].id);
    },
    [selectedId, scenarios],
  );

  const selectedScenario = scenarios.find((s) => s.id === selectedId) || null;
  const selectedResult = selectedId ? results.get(selectedId) || null : null;

  const runCount = results.size;
  const passedCount = Array.from(results.values()).filter((r) => r.top1_match).length;
  const partialCount = Array.from(results.values()).filter((r) => !r.top1_match && r.top3_match).length;
  const failedCount = Array.from(results.values()).filter((r) => !r.top1_match && !r.top3_match).length;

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
          <h1 style={{ fontSize: 20, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>
            Scenario Lab
          </h1>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {scenarios.length} test scenarios
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)", fontFamily: "'JetBrains Mono', monospace" }}>
            {runCount} / {scenarios.length} run
            <span style={{ color: "var(--success)", marginLeft: 8 }}>{passedCount} passed</span>
            <span style={{ color: "var(--warning)", marginLeft: 8 }}>{partialCount} partial</span>
            <span style={{ color: "var(--critical)", marginLeft: 8 }}>{failedCount} failed</span>
          </span>
          <button
            onClick={handleRunAll}
            disabled={runAllRunning || loading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 20px",
              background: runAllRunning || loading ? "var(--bg-overlay)" : "var(--info)",
              color: runAllRunning || loading ? "var(--text-muted)" : "var(--text-inverse)",
              border: "none",
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              cursor: runAllRunning || loading ? "not-allowed" : "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {runAllRunning ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Play size={14} />}
            {runAllRunning ? "Running..." : "Run All"}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            margin: "8px 24px 0",
            padding: "8px 16px",
            background: "var(--critical-muted)",
            border: "1px solid var(--critical)",
            borderRadius: 8,
            color: "var(--critical)",
            fontSize: 13,
            flexShrink: 0,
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
          onNavigate={handleNavigate}
        />
      </div>
    </motion.div>
  );
}
