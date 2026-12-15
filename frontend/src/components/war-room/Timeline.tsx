// ABOUTME: 60-minute alarm rate timeline using Apache ECharts area chart.
// ABOUTME: Shows alarm rate over time with gradient fill, spike threshold, and current value marker.

import ReactECharts from "echarts-for-react";
import type { DashboardMetrics } from "../../types/alarm";

interface Props {
  metrics: DashboardMetrics | null;
  loading: boolean;
}

export default function Timeline({ metrics, loading }: Props) {
  if (loading || !metrics) {
    return (
      <div
        style={{
          height: 140,
          background: "var(--bg-surface)",
          border: "1px solid var(--border-default)",
          borderRadius: 4,
          animation: "pulse 1.5s ease-in-out infinite",
        }}
      />
    );
  }

  const history = metrics.alarm_rate_history;
  const times = history.map((h) => {
    const d = new Date(h.timestamp);
    return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
  });
  const rates = history.map((h) => h.rate);
  const spikeThreshold = 10;

  const belowThreshold = rates.map((r) => Math.min(r, spikeThreshold));
  const aboveThreshold = rates.map((r) =>
    r > spikeThreshold ? r : null
  );

  const currentRate = rates.length > 0 ? rates[rates.length - 1] : 0;
  const isAboveThreshold = currentRate > spikeThreshold;

  const option = {
    backgroundColor: "transparent",
    grid: {
      top: 24,
      right: 16,
      bottom: 24,
      left: 48,
    },
    tooltip: {
      trigger: "axis" as const,
      backgroundColor: "#1C2333",
      borderColor: "#1E293B",
      textStyle: { color: "#F1F5F9", fontSize: 12 },
      formatter: (params: Array<{ value: number | null; axisValue: string }>) => {
        const p = params.find((x) => x.value != null);
        if (!p) return "";
        return `<strong>${p.axisValue}</strong><br/>Rate: ${Number(p.value).toFixed(1)}/min`;
      },
    },
    xAxis: {
      type: "category" as const,
      data: times,
      axisLine: { lineStyle: { color: "#1E293B" } },
      axisLabel: { color: "#64748B", fontSize: 10 },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value" as const,
      axisLine: { show: false },
      axisLabel: { color: "#64748B", fontSize: 10 },
      splitLine: { lineStyle: { color: "#1E293B", type: "dashed" as const } },
    },
    series: [
      {
        name: "Normal",
        type: "line",
        data: belowThreshold,
        smooth: true,
        showSymbol: false,
        lineStyle: { color: "#3B82F6", width: 2 },
        areaStyle: {
          color: {
            type: "linear" as const,
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(59, 130, 246, 0.3)" },
              { offset: 1, color: "rgba(59, 130, 246, 0.02)" },
            ],
          },
        },
        z: 2,
      },
      {
        name: "Spike",
        type: "line",
        data: aboveThreshold,
        smooth: true,
        showSymbol: false,
        connectNulls: false,
        lineStyle: { color: "#EF4444", width: 2 },
        areaStyle: {
          color: {
            type: "linear" as const,
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(239, 68, 68, 0.35)" },
              { offset: 1, color: "rgba(239, 68, 68, 0.05)" },
            ],
          },
        },
        z: 3,
      },
      {
        name: "Threshold",
        type: "line",
        data: [],
        markLine: {
          silent: true,
          data: [
            {
              yAxis: spikeThreshold,
              lineStyle: {
                color: "#EF4444",
                type: "dashed" as const,
                width: 1,
              },
              label: {
                formatter: "Spike Threshold",
                color: "#EF4444",
                fontSize: 10,
                position: "insideEndTop" as const,
              },
            },
          ],
        },
      },
      {
        name: "Current",
        type: "scatter",
        data: rates.length > 0 ? [[times.length - 1, currentRate]] : [],
        symbolSize: 8,
        z: 10,
        itemStyle: {
          color: isAboveThreshold ? "#EF4444" : "#3B82F6",
          borderColor: "#0B0F1A",
          borderWidth: 2,
        },
      },
    ],
  };

  return (
    <div
      style={{
        height: 140,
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
          top: 6,
          right: 12,
          fontSize: 11,
          fontFamily: "'JetBrains Mono', monospace",
          color: isAboveThreshold ? "#EF4444" : "#3B82F6",
          zIndex: 2,
        }}
      >
        {currentRate.toFixed(1)}/min
      </div>
      <ReactECharts
        option={option}
        style={{ height: "100%", width: "100%" }}
        opts={{ renderer: "canvas" }}
      />
    </div>
  );
}
