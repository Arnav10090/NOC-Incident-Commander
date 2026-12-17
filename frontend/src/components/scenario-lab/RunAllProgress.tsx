// ABOUTME: Indeterminate progress bar shown during batch scenario execution.
// ABOUTME: Displays shimmer animation while running, fills green on completion.

import { motion } from "framer-motion";

interface Props {
  running: boolean;
  complete: boolean;
  summary?: { passed: number; partial: number; failed: number };
}

export default function RunAllProgress({ running, complete, summary }: Props) {
  if (!running && !complete) return null;

  return (
    <div style={{ padding: "0 0 4px" }}>
      <div
        style={{
          height: 3,
          background: "var(--bg-overlay)",
          borderRadius: 2,
          overflow: "hidden",
          position: "relative",
        }}
      >
        {running && !complete && (
          <motion.div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              height: "100%",
              width: "40%",
              background: "var(--info)",
              borderRadius: 2,
            }}
            animate={{ x: ["-100%", "350%"] }}
            transition={{
              repeat: Infinity,
              duration: 1.5,
              ease: "easeInOut",
            }}
          />
        )}
        {complete && (
          <motion.div
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            style={{
              height: "100%",
              background: "var(--success)",
              borderRadius: 2,
            }}
          />
        )}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: 4,
        }}
      >
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
          {running && !complete && "Running 30 scenarios..."}
          {complete &&
            summary &&
            `30 scenarios complete — ${summary.passed} passed, ${summary.partial} partial, ${summary.failed} failed`}
        </span>
      </div>
    </div>
  );
}
