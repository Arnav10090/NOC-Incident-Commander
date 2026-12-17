// ABOUTME: Calibration curve showing predicted confidence vs actual accuracy.
// ABOUTME: Plots backend-computed buckets with a perfect-calibration diagonal reference.

import ReactECharts from "echarts-for-react";
import type { CalibrationBucket } from "../../types/scenario";

interface Props {
  buckets: CalibrationBucket[];
}

export default function CalibrationCurve({ buckets }: Props) {
  if (buckets.length === 0) {
    return (
      <div
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border-default)",
          borderRadius: 4,
          padding: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 300,
          color: "var(--text-muted)",
          fontSize: 13,
        }}
      >
        Run scenarios to generate calibration data
      </div>
    );
  }

  const sorted = [...buckets].sort((a, b) => a.predicted - b.predicted);
  const predicted = sorted.map((b) => b.predicted);
  const actual = sorted.map((b) => b.actual);
  const diagonal = [0, 1];

  const option = {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "axis" as const,
      backgroundColor: "#1C2333",
      borderColor: "#1E293B",
      textStyle: { color: "#E2E8F0", fontSize: 12 },
    },
    grid: {
      top: 32,
      right: 16,
      bottom: 40,
      left: 48,
    },
    xAxis: {
      type: "value" as const,
      name: "Predicted Confidence",
      nameLocation: "middle" as const,
      nameGap: 24,
      nameTextStyle: { color: "#64748B", fontSize: 11 },
      min: 0,
      max: 1,
      axisLabel: {
        color: "#64748B",
        fontSize: 11,
        formatter: (v: number) => `${(v * 100).toFixed(0)}%`,
      },
      splitLine: { lineStyle: { color: "#1E293B", type: "dashed" as const } },
      axisLine: { lineStyle: { color: "#1E293B" } },
    },
    yAxis: {
      type: "value" as const,
      name: "Actual Accuracy",
      nameLocation: "middle" as const,
      nameGap: 36,
      nameTextStyle: { color: "#64748B", fontSize: 11 },
      min: 0,
      max: 1,
      axisLabel: {
        color: "#64748B",
        fontSize: 11,
        formatter: (v: number) => `${(v * 100).toFixed(0)}%`,
      },
      splitLine: { lineStyle: { color: "#1E293B", type: "dashed" as const } },
      axisLine: { show: false },
    },
    series: [
      {
        name: "Perfect Calibration",
        type: "line" as const,
        data: diagonal.map((v) => [v, v]),
        symbol: "none",
        lineStyle: { color: "#64748B", type: "dashed" as const, width: 1 },
        tooltip: { show: false },
      },
      {
        name: "Actual",
        type: "line" as const,
        data: predicted.map((p, i) => [p, actual[i]]),
        symbol: "circle",
        symbolSize: 6,
        lineStyle: { color: "#3B82F6", width: 2 },
        itemStyle: { color: "#3B82F6" },
        areaStyle: {
          color: {
            type: "linear" as const,
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(239, 68, 68, 0.1)" },
              { offset: 1, color: "rgba(239, 68, 68, 0.02)" },
            ],
          },
        },
      },
    ],
  };

  return (
    <div
      style={{
        background: "var(--bg-surface)",
        border: "1px solid var(--border-default)",
        borderRadius: 4,
        padding: "16px 16px 8px",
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
        Calibration Curve
      </span>
      <ReactECharts
        option={option}
        style={{ height: 280 }}
        opts={{ renderer: "svg" }}
      />
    </div>
  );
}
