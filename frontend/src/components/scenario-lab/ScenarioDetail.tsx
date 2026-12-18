// ABOUTME: Right panel showing scenario header, topology preview, faults, ground truth, and results.
// ABOUTME: Matches mockup: header with nav arrows + run button, 2-column middle, bottom results area.

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Check,
  X,
  Minus,
  FlaskConical,
  Target,
  Zap,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Loader2,
} from "lucide-react";
import type { Topology } from "../../types/topology";
import type { Scenario, ScenarioResult } from "../../types/scenario";
import type { Candidate } from "../../types/incident";
import { scenariosApi, topologyApi } from "../../lib/api";
import TopologyGraph from "../war-room/TopologyGraph";

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: "var(--success)",
  medium: "var(--warning)",
  hard: "var(--critical)",
};

const CATEGORY_LABELS: Record<string, string> = {
  single_fault: "Single Fault",
  multi_fault: "Multi-Fault",
  silent_failure: "Silent Failure",
  maintenance_decoy: "Maintenance Decoy",
  backup_path: "Backup Path",
  shared_risk: "Shared Risk",
  cascading: "Cascading",
  ambiguous: "Ambiguous",
};

function ResultBanner({ result }: { result: ScenarioResult }) {
  let bgColor: string;
  let textColor: string;
  let icon: React.ReactNode;
  let label: string;

  if (result.top1_match) {
    bgColor = "var(--success-muted)";
    textColor = "var(--success)";
    icon = <Check size={18} />;
    label = "Correct — Top-1 Match";
  } else if (result.top3_match) {
    bgColor = "var(--warning-muted)";
    textColor = "var(--warning)";
    icon = <Minus size={18} />;
    label = "Partial — Top-3 Match";
  } else {
    bgColor = "var(--critical-muted)";
    textColor = "var(--critical)";
    icon = <X size={18} />;
    label = "Incorrect — Root Cause Missed";
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 16px",
        background: bgColor,
        borderRadius: 8,
        border: `1px solid ${textColor}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ color: textColor }}>{icon}</div>
        <span style={{ fontSize: 14, fontWeight: 600, color: textColor }}>{label}</span>
      </div>
      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "var(--text-muted)" }}>
        {result.time_ms}ms
      </span>
    </motion.div>
  );
}

function CandidateCard({ candidate, isGroundTruth, index }: { candidate: Candidate; isGroundTruth: boolean; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04 }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 12px",
        background: isGroundTruth ? "var(--success-muted)" : "var(--bg-overlay)",
        border: `1px solid ${isGroundTruth ? "var(--success)" : "var(--border-default)"}`,
        borderRadius: 6,
      }}
    >
      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 600, color: "var(--text-muted)", width: 20 }}>
        #{candidate.rank}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)" }}>{candidate.device_name}</span>
          <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>{candidate.device_type}</span>
          {isGroundTruth && (
            <span style={{ fontSize: 9, fontWeight: 600, color: "var(--success)", padding: "1px 5px", borderRadius: 999, border: "1px solid var(--success)" }}>
              GROUND TRUTH
            </span>
          )}
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
          {(candidate.score * 100).toFixed(0)}%
        </div>
      </div>
    </motion.div>
  );
}

function NavBtn({ icon, title, onClick }: { icon: React.ReactNode; title: string; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 32, height: 32, borderRadius: 8,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "var(--bg-overlay)", border: "1px solid var(--border-default)",
        color: "var(--text-muted)", cursor: onClick ? "pointer" : "default",
        opacity: onClick ? 1 : 0.4,
        transition: "all 0.15s",
      }}
      onMouseEnter={(e) => { if (onClick) { e.currentTarget.style.background = "#334155"; e.currentTarget.style.color = "#F1F5F9"; } }}
      onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-overlay)"; e.currentTarget.style.color = "var(--text-muted)"; }}
    >
      {icon}
    </button>
  );
}

interface Props {
  scenario: Scenario | null;
  result: ScenarioResult | null;
  onResultUpdate: (result: ScenarioResult) => void;
  onNavigate?: (direction: "prev" | "next") => void;
}

export default function ScenarioDetail({ scenario, result, onResultUpdate, onNavigate }: Props) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [baseTopology, setBaseTopology] = useState<Topology | null>(null);
  const [topoLoading, setTopoLoading] = useState(false);
  const [topoExpanded, setTopoExpanded] = useState(false);

  useEffect(() => {
    if (!scenario) return;
    if (scenario.topology_override) {
      setBaseTopology(scenario.topology_override);
      return;
    }
    setTopoLoading(true);
    const faultDeviceIds = new Set(scenario.faults.map((f) => f.device_id));
    const groundTruthIds = new Set(scenario.ground_truth);
    const relevantIds = new Set([...faultDeviceIds, ...groundTruthIds]);

    topologyApi
      .getTopology()
      .then((fullTopo) => {
        const neighborIds = new Set<string>();
        for (const link of fullTopo.links) {
          if (relevantIds.has(link.source_id)) neighborIds.add(link.target_id);
          if (relevantIds.has(link.target_id)) neighborIds.add(link.source_id);
        }
        const keepIds = new Set([...relevantIds, ...neighborIds]);
        const devices = fullTopo.devices.filter((d) => keepIds.has(d.id));
        const links = fullTopo.links.filter((l) => keepIds.has(l.source_id) && keepIds.has(l.target_id));
        setBaseTopology({ devices, links });
      })
      .catch(() => setBaseTopology(null))
      .finally(() => setTopoLoading(false));
  }, [scenario?.id]);

  if (!scenario) {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, color: "var(--text-muted)" }}>
        <FlaskConical size={48} strokeWidth={1} />
        <span style={{ fontSize: 15 }}>Select a scenario to begin testing</span>
      </div>
    );
  }

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await scenariosApi.run(scenario.id);
      onResultUpdate(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run failed");
    } finally {
      setRunning(false);
    }
  };

  const idParts = scenario.id.toUpperCase().split("-");
  const shortId = idParts.length >= 2 ? `${idParts[0]}-${idParts[1]}` : scenario.id.toUpperCase();
  const displayName = scenario.name.replace(/^[A-Z]+-\d+:\s*/, "");

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "16px 20px", minHeight: 0, overflowY: "auto" }}>

      {/* ── Row 1: Header ── */}
      <div style={{ flexShrink: 0, marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-primary)", margin: 0, lineHeight: 1.3 }}>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", color: "var(--text-muted)", marginRight: 6 }}>{shortId}</span>
              · {displayName}
            </h2>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
              <span style={{ fontSize: 11, padding: "2px 10px", borderRadius: 999, border: "1px solid var(--info)", color: "var(--info)" }}>
                {CATEGORY_LABELS[scenario.category] || scenario.category}
              </span>
              <span style={{
                fontSize: 11, padding: "2px 10px", borderRadius: 999,
                border: `1px solid ${DIFFICULTY_COLORS[scenario.difficulty] || "var(--text-muted)"}`,
                color: DIFFICULTY_COLORS[scenario.difficulty] || "var(--text-muted)",
                textTransform: "capitalize",
              }}>
                {scenario.difficulty}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <NavBtn icon={<ChevronUp size={14} />} title="Previous scenario" onClick={onNavigate ? () => onNavigate("prev") : undefined} />
            <NavBtn icon={<ChevronDown size={14} />} title="Next scenario" onClick={onNavigate ? () => onNavigate("next") : undefined} />
            <button
              onClick={handleRun}
              disabled={running}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "7px 16px", borderRadius: 8, border: "none",
                background: running ? "var(--bg-overlay)" : "var(--info)",
                color: running ? "var(--text-muted)" : "var(--text-inverse)",
                fontSize: 13, fontWeight: 600,
                cursor: running ? "not-allowed" : "pointer",
                transition: "all 0.15s",
              }}
            >
              {running ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Play size={14} />}
              {running ? "Running..." : "Run scenario"}
            </button>
          </div>
        </div>
      </div>

      {/* ── Row 2: Description ── */}
      <p style={{ flexShrink: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, margin: "0 0 12px" }}>
        {scenario.description}
      </p>

      {error && (
        <div style={{ flexShrink: 0, padding: "6px 12px", background: "var(--critical-muted)", border: "1px solid var(--critical)", borderRadius: 6, color: "var(--critical)", fontSize: 12, marginBottom: 8 }}>
          {error}
        </div>
      )}

      {/* ── Row 3: Middle section (flex-1, 2-column) ── */}
      <div style={{ flex: 1, display: "flex", gap: 12, minHeight: 0, marginBottom: 12 }}>

        {/* Left: Topology preview (~60%) */}
        <div style={{ flex: 3, display: "flex", flexDirection: "column", minHeight: 250, background: "var(--bg-surface)", border: "1px solid var(--border-default)", borderRadius: 8, overflow: "hidden" }}>
          <div style={{ flexShrink: 0, display: "flex", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid rgba(30,41,59,0.15)" }}>
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)" }}>
              Topology Preview
            </span>
            <button
              onClick={() => setTopoExpanded(true)}
              title="Expand"
              style={{ display: "none" }}
            >
              <Maximize2 size={11} />
            </button>
          </div>
          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <TopologyGraph
              topology={baseTopology}
              loading={topoLoading}
              selectedDevice={scenario.faults[0]?.device_id}
            />
          </div>
          <div style={{ flexShrink: 0, display: "flex", gap: 12, padding: "4px 12px", borderTop: "1px solid rgba(30,41,59,0.15)", alignItems: "center" }}>
            {[
              { color: "var(--success)", label: "Expected root cause" },
              { color: "var(--critical)", label: "Injected fault" },
              { color: "var(--text-muted)", label: "Other" },
            ].map(({ color, label }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: color }} />
                <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Faults + Ground truth (~40%) */}
        <div style={{ flex: 2, display: "flex", flexDirection: "column", gap: 10, minHeight: 0, minWidth: 0 }}>
          {/* Fault injection card */}
          <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-default)", borderRadius: 8, padding: 14, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
              <Zap size={13} style={{ color: "var(--critical)" }} />
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--critical)" }}>
                Fault Injection
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {scenario.faults.map((fault, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 500, color: "var(--text-primary)", minWidth: 54 }}>
                    {fault.device_id}
                  </span>
                  <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 4, background: "var(--critical-muted)", color: "var(--critical)", textTransform: "uppercase", fontWeight: 600 }}>
                    {fault.fault_type}
                  </span>
                  <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                    {fault.alarms.length} alarm{fault.alarms.length !== 1 ? "s" : ""}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Expected root cause card */}
          <div style={{ background: "var(--success-muted)", border: "1px solid var(--success)", borderRadius: 8, padding: 14, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
              <Target size={13} style={{ color: "var(--success)" }} />
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--success)" }}>
                Expected Root Cause
              </span>
            </div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 18, fontWeight: 700, color: "var(--text-primary)" }}>
              {scenario.ground_truth.join(", ")}
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 4: Bottom results area ── */}
      <div style={{ flexShrink: 0 }}>
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div key="results" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <ResultBanner result={result} />
              {result.candidates.length > 0 && (
                <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
                  {result.candidates.slice(0, 5).map((c, i) => (
                    <div key={c.device_id} style={{ flex: "0 0 auto", minWidth: 180 }}>
                      <CandidateCard candidate={c} isGroundTruth={scenario.ground_truth.includes(c.device_id)} index={i} />
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                padding: "20px 16px",
                background: "var(--bg-surface)", border: "1px solid var(--border-default)", borderRadius: 8,
                gap: 6,
              }}
            >
              <Loader2 size={24} style={{ color: "var(--text-muted)", opacity: 0.3 }} />
              <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-muted)" }}>Not run yet</span>
              <span style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center" }}>
                Run this scenario to compare the engine's answer with the expected root cause.
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Fullscreen topology modal ── */}
      {topoExpanded && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.85)", backdropFilter: "blur(4px)", display: "flex", flexDirection: "column" }}
          onClick={(e) => { if (e.target === e.currentTarget) setTopoExpanded(false); }}
        >
          <div style={{ flexShrink: 0, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px", borderBottom: "1px solid rgba(30,41,59,0.3)" }}>
            <span style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>Topology Preview — {shortId}</span>
            <button
              onClick={() => setTopoExpanded(false)}
              style={{ width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-overlay)", border: "1px solid rgba(30,41,59,0.4)", color: "var(--text-muted)", cursor: "pointer" }}
            >
              <X size={16} />
            </button>
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <TopologyGraph
              topology={baseTopology}
              loading={topoLoading}
              selectedDevice={scenario.faults[0]?.device_id}
            />
          </div>
        </div>
      )}
    </div>
  );
}
