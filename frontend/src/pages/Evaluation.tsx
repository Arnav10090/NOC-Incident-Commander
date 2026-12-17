// ABOUTME: Evaluation & AI Controls page — the system scorecard for judges.
// ABOUTME: Tabbed layout switching between Performance metrics and AI Controls checklist.

import { useState } from "react";
import { motion } from "framer-motion";
import PerformanceTab from "../components/evaluation/PerformanceTab";
import AIControlsTab from "../components/evaluation/AIControlsTab";

type Tab = "performance" | "controls";

export default function Evaluation() {
  const [activeTab, setActiveTab] = useState<Tab>("performance");

  const tabs: { key: Tab; label: string }[] = [
    { key: "performance", label: "Performance" },
    { key: "controls", label: "AI Controls" },
  ];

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
      {/* Header with tabs */}
      <div
        style={{
          padding: "16px 24px 0",
          borderBottom: "1px solid var(--border-default)",
          flexShrink: 0,
        }}
      >
        <h1
          style={{
            fontSize: 20,
            fontWeight: 600,
            color: "var(--text-primary)",
            margin: "0 0 16px",
          }}
        >
          Evaluation
        </h1>
        <div style={{ display: "flex", gap: 24 }}>
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              style={{
                padding: "0 0 10px",
                background: "none",
                border: "none",
                borderBottom:
                  activeTab === key
                    ? "2px solid var(--info)"
                    : "2px solid transparent",
                fontSize: 14,
                fontWeight: activeTab === key ? 600 : 400,
                color:
                  activeTab === key
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: "hidden", display: "flex" }}>
        {activeTab === "performance" ? (
          <PerformanceTab />
        ) : (
          <AIControlsTab />
        )}
      </div>
    </motion.div>
  );
}
