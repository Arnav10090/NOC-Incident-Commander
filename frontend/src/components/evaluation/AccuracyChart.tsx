// ABOUTME: Grouped bar chart showing top-1 and top-3 accuracy by scenario category.
// ABOUTME: Uses ECharts with design system colors and an 85% target reference line.

import ReactECharts from "echarts-for-react";
import type { EvalSummary } from "../../types/scenario";

const CATEGORY_LABELS: Record<string, string> = {
  single_fault: "Single Fault",
  multi_fault: "Multi-Fault",
  silent_failure: "Silent Failure",
  maintenance_decoy: "Maint. Decoy",
  backup_path: "Backup Path",
  shared_risk: "Shared Risk",
  cascading: "Cascading",
  ambiguous: "Ambiguous",
};

interface Props {
  data: EvalSummary | null;
}

export default function AccuracyChart({ data }: Props) {
  if (!data || Object.keys(data.by_category).length === 0) {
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
        Run scenarios to generate evaluation data
      </div>
    );
  }

  const categories = Object.keys(data.by_category);
  const categoryLabels = categories.map(
    (c) => CATEGORY_LABELS[c] || c
  );
  const top1Values = categories.map(
    (c) => ((data.by_category[c]?.top1_accuracy ?? 0) * 100).toFixed(1)
  );
  const top3Values = categories.map(
    (c) => ((data.by_category[c]?.top3_accuracy ?? 0) * 100).toFixed(1)
  );

  const option = {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "axis" as const,
      backgroundColor: "#1C2333",
      borderColor: "#1E293B",
      textStyle: { color: "#E2E8F0", fontSize: 12 },
      formatter: (params: Array<{ seriesName: string; value: string; axisValue: string }>) => {
        const header = params[0]?.axisValue || "";
        const lines = params.map(
          (p) => `${p.seriesName}: ${p.value}%`
        );
        return `<strong>${header}</strong><br/>${lines.join("<br/>")}`;
      },
    },
    legend: {
      top: 0,
      right: 0,
      textStyle: { color: "#94A3B8", fontSize: 11 },
      itemWidth: 12,
      itemHeight: 8,
    },
    grid: {
      top: 32,
      right: 16,
      bottom: 48,
      left: 48,
    },
    xAxis: {
      type: "category" as const,
      data: categoryLabels,
      axisLabel: {
        color: "#64748B",
        fontSize: 10,
        rotate: 30,
      },
      axisLine: { lineStyle: { color: "#1E293B" } },
      axisTick: { show: false },
    },
    yAxis: {
      type: "value" as const,
      max: 100,
      axisLabel: {
        color: "#64748B",
        fontSize: 11,
        formatter: "{value}%",
      },
      splitLine: { lineStyle: { color: "#1E293B", type: "dashed" as const } },
      axisLine: { show: false },
    },
    series: [
      {
        name: "Top-1",
        type: "bar" as const,
        data: top1Values,
        barWidth: 16,
        itemStyle: { color: "#3B82F6", borderRadius: [2, 2, 0, 0] },
      },
      {
        name: "Top-3",
        type: "bar" as const,
        data: top3Values,
        barWidth: 16,
        itemStyle: { color: "#10B981", borderRadius: [2, 2, 0, 0] },
      },
      {
        name: "Target (85%)",
        type: "line" as const,
        data: categories.map(() => 85),
        symbol: "none",
        lineStyle: { color: "#64748B", type: "dashed" as const, width: 1 },
        tooltip: { show: false },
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
        Accuracy by Category
      </span>
      <ReactECharts
        option={option}
        style={{ height: 280 }}
        opts={{ renderer: "svg" }}
      />
    </div>
  );
}
