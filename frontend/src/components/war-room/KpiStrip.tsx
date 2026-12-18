// ABOUTME: KPI strip showing 5 real-time metrics across the top of the War Room.
// ABOUTME: Displays active storms, total alarms, affected devices, alarm rate (with sparkline), and mean duration.

import { useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { DashboardMetrics } from "../../types/alarm";
import { formatDuration } from "../../lib/utils";

interface KpiCardProps {
  label: string;
  value: string | number;
  prev?: number;
  current?: number;
  sub?: string;
  color?: string;
  borderless?: boolean;
}

function TrendArrow({ prev, current }: { prev: number; current: number }) {
  if (prev === 0 && current === 0) return null;
  const diff = current - prev;
  if (diff === 0) return null;
  const pct = prev !== 0 ? Math.abs(Math.round((diff / prev) * 100)) : 0;
  const up = diff > 0;
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 500,
        color: up ? "var(--critical)" : "var(--success)",
        marginLeft: 6,
      }}
    >
      {up ? "▲" : "▼"}
      {pct > 0 && `${pct}%`}
    </span>
  );
}

function KpiCard({
  label,
  value,
  prev,
  current,
  sub,
  color,
  borderless,
}: KpiCardProps) {
  return (
    <div
      style={{
        flex: 1,
        padding: "8px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 2,
        borderRight: borderless ? "none" : "1px solid var(--border-default)",
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          color: "var(--text-muted)",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "baseline" }}>
        <AnimatePresence mode="popLayout">
          <motion.span
            key={String(value)}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 32,
              fontWeight: 600,
              color: color || "var(--text-primary)",
              lineHeight: 1,
              fontFeatureSettings: "'tnum'",
            }}
          >
            {value}
          </motion.span>
        </AnimatePresence>
        {prev !== undefined && current !== undefined && (
          <TrendArrow prev={prev} current={current} />
        )}
      </div>
      {sub && (
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{sub}</span>
      )}
    </div>
  );
}

function Sparkline({
  data,
}: {
  data: Array<{ timestamp: string; rate: number }>;
}) {
  if (data.length < 2) return null;
  const max = Math.max(...data.map((d) => d.rate), 1);
  const w = 48;
  const h = 20;
  const points = data
    .map((d, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - (d.rate / max) * h;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polyline
        points={points}
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth={1.5}
      />
    </svg>
  );
}

interface Props {
  metrics: DashboardMetrics | null;
  prevMetrics?: DashboardMetrics | null;
  loading: boolean;
  stormFlash?: boolean;
}

export default function KpiStrip({
  metrics,
  prevMetrics,
  loading,
  stormFlash,
}: Props) {
  if (loading || !metrics) {
    return (
      <div style={{ display: "flex", height: 56 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              background: "var(--bg-surface)",
              borderRadius: 4,
              animation: "pulse 1.5s ease-in-out infinite",
              animationDelay: `${i * 0.3}s`,
            }}
          />
        ))}
      </div>
    );
  }

  const prev = prevMetrics || metrics;

  return (
    <div
      style={{
        display: "flex",
        background: "var(--bg-surface)",
        border: `1px solid ${stormFlash ? "var(--critical)" : "var(--border-default)"}`,
        borderRadius: 4,
        transition: "border-color 0.3s ease",
        animation: stormFlash ? "stormFlash 1s ease-out" : undefined,
      }}
    >
      <KpiCard
        label="Active Storms"
        value={metrics.active_storms}
        prev={prev.active_storms}
        current={metrics.active_storms}
        color={
          metrics.active_storms > 0 ? "var(--critical)" : "var(--success)"
        }
      />
      <KpiCard
        label="Total Alarms"
        value={metrics.total_alarms}
        prev={prev.total_alarms}
        current={metrics.total_alarms}
      />
      <KpiCard
        label="Affected Devices"
        value={metrics.affected_devices}
        prev={prev.affected_devices}
        current={metrics.affected_devices}
      />
      <div
        style={{
          flex: 1,
          padding: "8px 16px",
          display: "flex",
          flexDirection: "column",
          gap: 2,
          borderRight: "1px solid var(--border-default)",
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 500,
            color: "var(--text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          Alarm Rate
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 32,
              fontWeight: 600,
              lineHeight: 1,
              fontFeatureSettings: "'tnum'",
            }}
          >
            {metrics.alarm_rate.toFixed(1)}
          </span>
          <Sparkline data={metrics.alarm_rate_history} />
        </div>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
          /min
        </span>
      </div>
      <KpiCard
        label="Mean Duration"
        value={formatDuration(metrics.mean_duration_seconds)}
        borderless
      />
    </div>
  );
}
