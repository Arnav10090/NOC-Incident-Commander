// ABOUTME: AI Controls checklist with grouped cards, filter tabs, and compliance summary.
// ABOUTME: Matches the PDF mockup: summary banner, 3 sections, 2 cards per row, evidence chips.

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Check, X, AlertTriangle, RefreshCw } from "lucide-react";
import ReactECharts from "echarts-for-react";
import type { AIControl } from "../../types/scenario";
import { evaluationApi } from "../../lib/api";
import { relativeTime } from "../../lib/utils";

const EVIDENCE_CHIPS: Record<string, string> = {
  approval_gate: "AWAITING_APPROVAL",
  confidence_threshold: "< 0.70 → escalate",
  llm_boundary: "Copilot only",
  hallucination_guard: "Grounded context",
  secret_protection: ".env only",
  evidence_grounding: "SignalScores",
  cost_budget: "Rate-limited",
};

const CONTROL_GROUPS: { title: string; ids: string[] }[] = [
  { title: "Human oversight", ids: ["approval_gate", "confidence_threshold"] },
  { title: "LLM safety", ids: ["llm_boundary", "hallucination_guard", "secret_protection"] },
  { title: "Quality and cost", ids: ["evidence_grounding", "cost_budget"] },
];

type Filter = "all" | "pass" | "fail";

function StatusIcon({ status }: { status: string }) {
  const size = 22;
  const iconSize = 13;
  if (status === "checking") {
    return (
      <div style={{ width: size, height: size, borderRadius: "50%", border: "2px solid var(--info)", borderTopColor: "transparent", flexShrink: 0, animation: "spin 0.8s linear infinite" }} />
    );
  }
  const map: Record<string, { bg: string; Icon: typeof Check }> = {
    pass: { bg: "var(--success)", Icon: Check },
    fail: { bg: "var(--critical)", Icon: X },
    warn: { bg: "var(--warning)", Icon: AlertTriangle },
  };
  const { bg, Icon } = map[status] ?? map.pass;
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <Icon size={iconSize} style={{ color: "#fff" }} strokeWidth={3} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "checking") {
    return (
      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--info)", background: "var(--info-muted)", border: "1px solid rgba(59,130,246,0.2)", borderRadius: 6, padding: "2px 10px" }}>
        Checking...
      </span>
    );
  }
  const color = status === "pass" ? "var(--success)" : status === "fail" ? "var(--critical)" : "var(--warning)";
  const bg = status === "pass" ? "var(--success-muted)" : status === "fail" ? "var(--critical-muted)" : "var(--warning-muted)";
  const label = status === "pass" ? "Passing" : status === "fail" ? "Failing" : "Warning";
  return (
    <span style={{ fontSize: 11, fontWeight: 600, color, background: bg, border: `1px solid ${color}33`, borderRadius: 6, padding: "2px 10px" }}>
      {label}
    </span>
  );
}

function EvidenceChip({ text }: { text: string }) {
  return (
    <span style={{
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 11,
      fontWeight: 500,
      color: "var(--info)",
      background: "var(--info-muted)",
      border: "1px solid rgba(59,130,246,0.2)",
      borderRadius: 6,
      padding: "2px 10px",
      whiteSpace: "nowrap",
    }}>
      {text}
    </span>
  );
}

function ControlCard({ control, index }: { control: AIControl; index: number }) {
  const chip = EVIDENCE_CHIPS[control.id];
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.2 }}
      style={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        gap: 14,
        padding: "16px 20px",
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 10,
      }}
    >
      <div style={{ paddingTop: 2 }}>
        <StatusIcon status={control.status} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>{control.name}</span>
          <StatusBadge status={control.status} />
        </div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 8, lineHeight: 1.5 }}>
          {control.description}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "'JetBrains Mono', monospace", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {control.evidence}
          </span>
          {chip && <EvidenceChip text={chip} />}
        </div>
      </div>
    </motion.div>
  );
}

interface TabProps {
  controls?: AIControl[];
  loading?: boolean;
}

export default function AIControlsTab(props: TabProps) {
  const [controls, setControls] = useState<AIControl[]>(props.controls ?? []);
  const [loading, setLoading] = useState(props.loading ?? true);
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const fetchControls = useCallback(() => {
    evaluationApi
      .controls()
      .then(setControls)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load controls"))
      .finally(() => { setLoading(false); setRerunning(false); });
  }, []);

  useEffect(() => {
    if (props.controls && props.controls.length > 0) {
      setControls(props.controls);
      setLoading(false);
    } else {
      fetchControls();
    }
  }, [props.controls, fetchControls]);

  function handleRerun() {
    setRerunning(true);
    setControls((prev) => prev.map((c) => ({ ...c, status: "checking" as string })));
    setTimeout(() => {
      evaluationApi
        .controls()
        .then((data) => {
          let i = 0;
          for (const ctrl of data) {
            setTimeout(() => {
              setControls((prev) => prev.map((c) => c.id === ctrl.id ? ctrl : c));
            }, i * 300);
            i++;
          }
          setTimeout(() => setRerunning(false), data.length * 300 + 200);
        })
        .catch(() => setRerunning(false));
    }, 1200);
  }

  const passed = controls.filter((c) => c.status === "pass").length;
  const failed = controls.filter((c) => c.status === "fail").length;
  const total = controls.length;
  const lastVerified = controls.length > 0 ? relativeTime(controls[0].last_verified) : "never";

  const filtered = filter === "all" ? controls : controls.filter((c) => c.status === filter);
  const filteredIds = new Set(filtered.map((c) => c.id));

  let ringColor = "#10B981";
  if (failed > 0) ringColor = "#EF4444";

  const ringOption = {
    backgroundColor: "transparent",
    series: [{
      type: "pie" as const,
      radius: ["65%", "82%"],
      avoidLabelOverlap: false,
      silent: true,
      label: { show: false },
      data: [
        { value: passed, itemStyle: { color: "#10B981" } },
        { value: failed, itemStyle: { color: "#EF4444" } },
        ...(total - passed - failed > 0 ? [{ value: total - passed - failed, itemStyle: { color: "#1E293B" } }] : []),
      ],
    }],
  };

  if (loading) {
    return (
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} style={{ height: 80, background: "var(--bg-surface)", borderRadius: 10, animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i * 0.1}s` }} />
        ))}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16, overflowY: "auto", flex: 1 }}
    >
      {error && (
        <div style={{ padding: "8px 16px", background: "var(--critical-muted)", border: "1px solid var(--critical)", borderRadius: 8, color: "var(--critical)", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Summary banner */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--bg-surface)", border: "1px solid var(--border-default)", borderRadius: 10, padding: "16px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ position: "relative", width: 72, height: 72 }}>
            <ReactECharts option={ringOption} style={{ width: 72, height: 72 }} opts={{ renderer: "svg" }} />
            <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", textAlign: "center" }}>
              <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 18, fontWeight: 700, color: ringColor, lineHeight: 1 }}>
                {passed}/{total}
              </div>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>
              {failed === 0 ? "All controls passing" : `${failed} control${failed > 1 ? "s" : ""} failing`}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Every guardrail verified in the latest check
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 2 }}>Passing</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: "var(--success)" }}>{passed}</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 2 }}>Failing</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: failed > 0 ? "var(--critical)" : "var(--text-muted)" }}>{failed}</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 2 }}>Last verified</div>
            <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-secondary)" }}>{lastVerified}</div>
          </div>
          <button
            onClick={handleRerun}
            disabled={rerunning}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 16px", borderRadius: 8,
              background: "transparent",
              border: "1px solid var(--info)",
              color: "var(--info)",
              fontSize: 13, fontWeight: 600,
              cursor: rerunning ? "wait" : "pointer",
              opacity: rerunning ? 0.6 : 1,
              transition: "all 0.15s",
            }}
          >
            <RefreshCw size={14} style={{ animation: rerunning ? "spin 1s linear infinite" : "none" }} />
            Re-run checks
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 4 }}>
          {([
            { key: "all" as Filter, label: `All ${total}` },
            { key: "pass" as Filter, label: `Passing ${passed}` },
            { key: "fail" as Filter, label: `Failing ${failed}` },
          ]).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              style={{
                padding: "6px 14px", borderRadius: 6, border: "none",
                fontSize: 12, fontWeight: 500, cursor: "pointer",
                background: filter === tab.key ? "var(--bg-overlay)" : "transparent",
                color: filter === tab.key ? "var(--text-primary)" : "var(--text-muted)",
                transition: "all 0.15s",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span style={{ fontSize: 11, color: "var(--text-muted)", fontStyle: "italic" }}>
          Failing controls show a red status and a &quot;what to do&quot; line
        </span>
      </div>

      {/* Grouped control cards */}
      {CONTROL_GROUPS.map((group) => {
        const groupControls = group.ids
          .map((id) => filtered.find((c) => c.id === id))
          .filter((c): c is AIControl => c !== undefined);
        if (groupControls.length === 0) return null;
        return (
          <div key={group.title}>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: 10, paddingLeft: 2 }}>
              {group.title}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {groupControls.map((control, i) => (
                <ControlCard key={control.id} control={control} index={i} />
              ))}
            </div>
          </div>
        );
      })}
    </motion.div>
  );
}
