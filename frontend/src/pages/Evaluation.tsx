// ABOUTME: Evaluation & AI Controls page — the system scorecard for judges.
// ABOUTME: Header with Run evaluation / Export buttons, tabs for Performance and AI Controls.

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { Play, Download, Loader2 } from "lucide-react";
import PerformanceTab from "../components/evaluation/PerformanceTab";
import AIControlsTab from "../components/evaluation/AIControlsTab";
import { evaluationApi, scenariosApi } from "../lib/api";
import { useScenarioResults } from "../hooks/useScenarioResults";
import type { EvalSummary, Scenario, AIControl } from "../types/scenario";

type Tab = "performance" | "controls";

export default function Evaluation() {
  const [activeTab, setActiveTab] = useState<Tab>("performance");
  const [summary, setSummary] = useState<EvalSummary | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [controls, setControls] = useState<AIControl[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<Date | null>(null);
  const { results, updateBatch } = useScenarioResults();
  const summaryRef = useRef(summary);
  summaryRef.current = summary;

  useEffect(() => {
    Promise.allSettled([
      evaluationApi.summary(),
      scenariosApi.list(),
      evaluationApi.controls(),
    ]).then(([sRes, scRes, cRes]) => {
      if (sRes.status === "fulfilled") { setSummary(sRes.value); setLastRun(new Date()); }
      if (scRes.status === "fulfilled") setScenarios(scRes.value);
      if (cRes.status === "fulfilled") setControls(cRes.value);
      setLoading(false);
    });
  }, []);

  const handleRunEvaluation = useCallback(async () => {
    setRunning(true);
    try {
      const batch = await scenariosApi.runAll();
      updateBatch(batch);
      const fresh = await evaluationApi.summary();
      setSummary(fresh);
      setLastRun(new Date());
      const freshControls = await evaluationApi.controls();
      setControls(freshControls);
    } catch { /* */ }
    finally { setRunning(false); }
  }, [updateBatch]);

  const [exportOpen, setExportOpen] = useState(false);

  const doDownload = useCallback((content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleExport = useCallback((format: "json" | "csv" | "pdf") => {
    const data = summaryRef.current;
    if (!data) return;
    setExportOpen(false);
    const date = new Date().toISOString().slice(0, 10);

    if (format === "json") {
      doDownload(JSON.stringify(data, null, 2), `noc-evaluation-${date}.json`, "application/json");
    } else if (format === "csv") {
      const rows = [
        ["Metric", "Value", "Target"],
        ["Top-1 Accuracy", `${(data.top1_accuracy * 100).toFixed(1)}%`, "85%"],
        ["Top-3 Accuracy", `${(data.top3_accuracy * 100).toFixed(1)}%`, "95%"],
        ["Mean MRR", data.mean_mrr.toFixed(3), "0.85"],
        ["Mean MTTR", `${data.mean_mttr_ms}ms`, ""],
        ["Calibration Error", data.calibration_error.toFixed(4), ""],
        [],
        ["Category", "Top-1", "Top-3", "MRR"],
        ...Object.entries(data.by_category).map(([cat, m]: [string, Record<string, number>]) => [
          cat, `${((m.top1_accuracy ?? 0) * 100).toFixed(1)}%`, `${((m.top3_accuracy ?? 0) * 100).toFixed(1)}%`, (m.mean_mrr ?? 0).toFixed(3),
        ]),
      ];
      doDownload(rows.map(r => r.join(",")).join("\n"), `noc-evaluation-${date}.csv`, "text/csv");
    } else {
      const html = `<html><head><title>NOC Evaluation Report</title><style>body{font-family:system-ui;padding:40px;max-width:800px;margin:0 auto}h1{font-size:24px}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{border:1px solid #ddd;padding:8px 12px;text-align:left}th{background:#f5f5f5;font-weight:600}.pass{color:green}.fail{color:red}</style></head><body><h1>NOC Incident Commander - Evaluation Report</h1><p>Generated: ${new Date().toLocaleString()}</p><h2>Summary</h2><table><tr><th>Metric</th><th>Value</th><th>Target</th></tr><tr><td>Top-1 Accuracy</td><td class="pass">${(data.top1_accuracy*100).toFixed(1)}%</td><td>85%</td></tr><tr><td>Top-3 Accuracy</td><td class="pass">${(data.top3_accuracy*100).toFixed(1)}%</td><td>95%</td></tr><tr><td>Mean MRR</td><td>${data.mean_mrr.toFixed(3)}</td><td>0.85</td></tr><tr><td>Mean MTTR</td><td>${data.mean_mttr_ms}ms</td><td>-</td></tr><tr><td>Calibration Error</td><td>${data.calibration_error.toFixed(4)}</td><td>-</td></tr></table><h2>By Category</h2><table><tr><th>Category</th><th>Top-1</th><th>Top-3</th><th>MRR</th></tr>${Object.entries(data.by_category).map(([cat, m]: [string, Record<string, number>]) => `<tr><td>${cat}</td><td>${((m.top1_accuracy??0)*100).toFixed(1)}%</td><td>${((m.top3_accuracy??0)*100).toFixed(1)}%</td><td>${(m.mean_mrr??0).toFixed(3)}</td></tr>`).join("")}</table></body></html>`;
      const w = window.open("", "_blank");
      if (w) { w.document.write(html); w.document.close(); w.print(); }
    }
  }, [doDownload]);

  const passCount = controls.filter((c) => c.status === "pass").length;
  const totalCount = controls.length;

  const relLastRun = lastRun
    ? `Last run · ${Math.max(0, Math.round((Date.now() - lastRun.getTime()) / 1000))}s ago`
    : "Last run · just now";

  if (loading) {
    return (
      <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "var(--bg-deepest)", padding: 24, gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ width: 140, height: 24, borderRadius: 8, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite" }} />
            <div style={{ width: 200, height: 14, borderRadius: 6, background: "var(--bg-surface)", marginTop: 8, animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.1s" }} />
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ width: 90, height: 36, borderRadius: 8, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.2s" }} />
            <div style={{ width: 130, height: 36, borderRadius: 8, background: "var(--info)", opacity: 0.3, animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.3s" }} />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ height: 100, borderRadius: 12, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i * 0.15}s` }} />
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, flex: 1 }}>
          <div style={{ borderRadius: 12, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.5s" }} />
          <div style={{ borderRadius: 12, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.6s" }} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, flex: 1 }}>
          <div style={{ borderRadius: 12, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.7s" }} />
          <div style={{ borderRadius: 12, background: "var(--bg-surface)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "0.8s" }} />
        </div>
      </div>
    );
  }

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
          padding: "16px 24px 0",
          borderBottom: "1px solid var(--border-default)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>
            Evaluation
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{relLastRun}</span>
            <div style={{ position: "relative" }}>
              <button
                onClick={() => setExportOpen(!exportOpen)}
                disabled={!summary}
                style={{
                  padding: "7px 16px",
                  borderRadius: 8,
                  border: "1px solid var(--border-default)",
                  background: "transparent",
                  color: summary ? "var(--text-primary)" : "var(--text-muted)",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: summary ? "pointer" : "default",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Download size={14} /> Export
              </button>
              {exportOpen && (
                <>
                  <div style={{ position: "fixed", inset: 0, zIndex: 49 }} onClick={() => setExportOpen(false)} />
                  <div style={{
                    position: "absolute", top: "100%", right: 0, marginTop: 4, zIndex: 50,
                    background: "var(--bg-surface)", border: "1px solid var(--border-default)",
                    borderRadius: 8, overflow: "hidden", boxShadow: "0 4px 16px rgba(0,0,0,0.4)", minWidth: 150,
                  }}>
                    {(["json", "csv", "pdf"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => handleExport(fmt)}
                        style={{
                          display: "block", width: "100%", padding: "9px 16px", border: "none",
                          background: "transparent", color: "var(--text-secondary)", fontSize: 13,
                          textAlign: "left", cursor: "pointer",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-overlay)"; e.currentTarget.style.color = "var(--text-primary)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-secondary)"; }}
                      >
                        Export as {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <button
              onClick={handleRunEvaluation}
              disabled={running}
              style={{
                padding: "7px 18px",
                borderRadius: 8,
                border: "none",
                background: running ? "var(--info-muted)" : "var(--info)",
                color: "white",
                fontSize: 13,
                fontWeight: 600,
                cursor: running ? "wait" : "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              {running ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Play size={14} />}
              {running ? "Running..." : "Run evaluation"}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 24 }}>
          <button
            onClick={() => setActiveTab("performance")}
            style={{
              padding: "0 0 10px",
              background: "none",
              border: "none",
              borderBottom: activeTab === "performance" ? "2px solid var(--info)" : "2px solid transparent",
              fontSize: 14,
              fontWeight: activeTab === "performance" ? 600 : 400,
              color: activeTab === "performance" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            Performance
          </button>
          <button
            onClick={() => setActiveTab("controls")}
            style={{
              padding: "0 0 10px",
              background: "none",
              border: "none",
              borderBottom: activeTab === "controls" ? "2px solid var(--info)" : "2px solid transparent",
              fontSize: 14,
              fontWeight: activeTab === "controls" ? 600 : 400,
              color: activeTab === "controls" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              transition: "all 0.15s ease",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            AI Controls
            {totalCount > 0 && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "'JetBrains Mono', monospace",
                  padding: "2px 8px",
                  borderRadius: 10,
                  background: passCount === totalCount ? "var(--success-muted)" : "var(--critical-muted)",
                  color: passCount === totalCount ? "var(--success)" : "var(--critical)",
                }}
              >
                {passCount}/{totalCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: "hidden", display: "flex" }}>
        {activeTab === "performance" ? (
          <PerformanceTab
            summary={summary}
            scenarios={scenarios}
            results={results}
            loading={loading}
          />
        ) : (
          <AIControlsTab controls={controls} loading={loading} />
        )}
      </div>
    </motion.div>
  );
}
