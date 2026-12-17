// ABOUTME: Right panel showing scenario definition, topology preview, and run results.
// ABOUTME: Displays fault specs, ground truth, candidate ranking, and match comparison.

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
  Clock,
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
    icon = <Check size={20} />;
    label = "Correct — Top-1 Match";
  } else if (result.top3_match) {
    bgColor = "var(--warning-muted)";
    textColor = "var(--warning)";
    icon = <Minus size={20} />;
    label = "Partial — Top-3 Match";
  } else {
    bgColor = "var(--critical-muted)";
    textColor = "var(--critical)";
    icon = <X size={20} />;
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
        padding: "12px 20px",
        background: bgColor,
        borderRadius: 4,
        border: `1px solid ${textColor}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ color: textColor }}>{icon}</div>
        <span style={{ fontSize: 15, fontWeight: 600, color: textColor }}>
          {label}
        </span>
      </div>
      <span
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 13,
          color: "var(--text-muted)",
        }}
      >
        Analyzed in {(result.time_ms / 1000).toFixed(1)}s
      </span>
    </motion.div>
  );
}

function CandidateCard({
  candidate,
  isGroundTruth,
  index,
}: {
  candidate: Candidate;
  isGroundTruth: boolean;
  index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 14px",
        background: isGroundTruth ? "var(--success-muted)" : "var(--bg-overlay)",
        border: `1px solid ${isGroundTruth ? "var(--success)" : "var(--border-default)"}`,
        borderRadius: 4,
      }}
    >
      <span
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-muted)",
          width: 20,
        }}
      >
        #{candidate.rank}
      </span>
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text-primary)" }}>
            {candidate.device_name}
          </span>
          <span
            style={{
              fontSize: 10,
              color: "var(--text-muted)",
              textTransform: "uppercase",
            }}
          >
            {candidate.device_type}
          </span>
          {isGroundTruth && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "var(--success)",
                padding: "1px 6px",
                borderRadius: 999,
                border: "1px solid var(--success)",
              }}
            >
              GROUND TRUTH
            </span>
          )}
        </div>
      </div>
      <div style={{ textAlign: "right" }}>
        <div
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 15,
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {(candidate.score * 100).toFixed(0)}%
        </div>
        <div
          style={{
            fontSize: 10,
            color: "var(--text-muted)",
          }}
        >
          conf {(candidate.confidence * 100).toFixed(0)}%
        </div>
      </div>
    </motion.div>
  );
}

interface Props {
  scenario: Scenario | null;
  result: ScenarioResult | null;
  onResultUpdate: (result: ScenarioResult) => void;
}

export default function ScenarioDetail({
  scenario,
  result,
  onResultUpdate,
}: Props) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [baseTopology, setBaseTopology] = useState<Topology | null>(null);
  const [topoLoading, setTopoLoading] = useState(false);

  useEffect(() => {
    if (!scenario) return;
    if (scenario.topology_override) {
      setBaseTopology(scenario.topology_override);
      return;
    }
    setTopoLoading(true);
    topologyApi
      .getTopology()
      .then(setBaseTopology)
      .catch(() => setBaseTopology(null))
      .finally(() => setTopoLoading(false));
  }, [scenario?.id]);

  if (!scenario) {
    return (
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          color: "var(--text-muted)",
        }}
      >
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

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        padding: 20,
        overflowY: "auto",
      }}
    >
      {/* Header */}
      <div>
        <h2
          style={{
            fontSize: 20,
            fontWeight: 600,
            color: "var(--text-primary)",
            margin: 0,
          }}
        >
          {scenario.name}
        </h2>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 8,
          }}
        >
          <span
            style={{
              fontSize: 11,
              padding: "2px 10px",
              borderRadius: 999,
              border: "1px solid var(--info)",
              color: "var(--info)",
            }}
          >
            {CATEGORY_LABELS[scenario.category] || scenario.category}
          </span>
          <span
            style={{
              fontSize: 11,
              padding: "2px 10px",
              borderRadius: 999,
              border: `1px solid ${DIFFICULTY_COLORS[scenario.difficulty] || "var(--text-muted)"}`,
              color:
                DIFFICULTY_COLORS[scenario.difficulty] || "var(--text-muted)",
              textTransform: "capitalize",
            }}
          >
            {scenario.difficulty}
          </span>
        </div>
        <p
          style={{
            fontSize: 14,
            color: "var(--text-secondary)",
            marginTop: 8,
            lineHeight: 1.5,
          }}
        >
          {scenario.description}
        </p>
      </div>

      {/* Topology preview */}
      <div
        style={{
          height: 250,
          background: "var(--bg-surface)",
          border: "1px solid var(--border-default)",
          borderRadius: 4,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 8,
            left: 12,
            fontSize: 11,
            fontWeight: 500,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--text-muted)",
            zIndex: 5,
            background: "var(--bg-surface)",
            padding: "2px 6px",
            borderRadius: 2,
          }}
        >
          Topology Preview
        </div>
        <TopologyGraph
          topology={baseTopology}
          loading={topoLoading}
          selectedDevice={scenario.faults[0]?.device_id}
        />
      </div>

      {/* Result banner */}
      <AnimatePresence>
        {result && <ResultBanner result={result} />}
      </AnimatePresence>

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

      {/* Fault specification */}
      <div
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--border-default)",
          borderRadius: 4,
          padding: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 12,
          }}
        >
          <Zap size={14} style={{ color: "var(--critical)" }} />
          <span
            style={{
              fontSize: 11,
              fontWeight: 500,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "var(--text-muted)",
            }}
          >
            Fault Injection
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {scenario.faults.map((fault, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                fontSize: 13,
              }}
            >
              <span
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  color: "var(--text-primary)",
                }}
              >
                {fault.device_id}
              </span>
              <span
                style={{
                  fontSize: 10,
                  padding: "1px 6px",
                  borderRadius: 999,
                  background: "var(--critical-muted)",
                  color: "var(--critical)",
                  textTransform: "uppercase",
                }}
              >
                {fault.fault_type}
              </span>
              <span style={{ color: "var(--text-muted)", fontSize: 12 }}>
                {fault.alarms.length} alarm{fault.alarms.length !== 1 ? "s" : ""}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Ground truth */}
      <div
        style={{
          background: "var(--success-muted)",
          border: "1px solid var(--success)",
          borderRadius: 4,
          padding: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 8,
          }}
        >
          <Target size={14} style={{ color: "var(--success)" }} />
          <span
            style={{
              fontSize: 11,
              fontWeight: 500,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "var(--success)",
            }}
          >
            Expected Root Cause
          </span>
        </div>
        <div
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 14,
            color: "var(--text-primary)",
          }}
        >
          {scenario.ground_truth.join(", ")}
        </div>
      </div>

      {/* Candidate ranking (after run) */}
      <AnimatePresence>
        {result && result.candidates.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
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
                Engine Output
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {result.candidates.slice(0, 5).map((c, i) => (
                <CandidateCard
                  key={c.device_id}
                  candidate={c}
                  isGroundTruth={scenario.ground_truth.includes(c.device_id)}
                  index={i}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Comparison */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              gap: 16,
              alignItems: "center",
            }}
          >
            <div
              style={{
                background: "var(--bg-overlay)",
                border: "1px solid var(--border-default)",
                borderRadius: 4,
                padding: 14,
                textAlign: "center",
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginBottom: 6,
                }}
              >
                Engine Says
              </div>
              <div
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 14,
                  color: "var(--text-primary)",
                }}
              >
                {result.candidates[0]?.device_name || "—"}
              </div>
            </div>
            <div
              style={{
                fontSize: 20,
                color: result.top1_match
                  ? "var(--success)"
                  : "var(--critical)",
              }}
            >
              {result.top1_match ? (
                <Check size={20} />
              ) : (
                <X size={20} />
              )}
            </div>
            <div
              style={{
                background: "var(--success-muted)",
                border: "1px solid var(--success)",
                borderRadius: 4,
                padding: 14,
                textAlign: "center",
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  color: "var(--success)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginBottom: 6,
                }}
              >
                Ground Truth
              </div>
              <div
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 14,
                  color: "var(--text-primary)",
                }}
              >
                {scenario.ground_truth.join(", ")}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Run button */}
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 8 }}>
        <button
          onClick={handleRun}
          disabled={running}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 32px",
            background: running ? "var(--bg-overlay)" : "var(--info)",
            color: running ? "var(--text-muted)" : "var(--text-inverse)",
            border: "none",
            borderRadius: 4,
            fontSize: 14,
            fontWeight: 600,
            cursor: running ? "not-allowed" : "pointer",
            transition: "all 0.15s ease",
          }}
        >
          {running ? (
            <Clock size={16} style={{ animation: "pulse 1s ease-in-out infinite" }} />
          ) : (
            <Play size={16} />
          )}
          {running ? "Running..." : result ? "Re-Run Scenario" : "Run Scenario"}
        </button>
      </div>
    </div>
  );
}
