import { cn } from "../../lib/utils";

interface KpiCardProps {
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
  className?: string;
}

export function KpiCard({ label, value, sub, color, className }: KpiCardProps) {
  return (
    <div className={cn("flex-1 px-6 py-4 flex flex-col items-center justify-center text-center", className)}>
      <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] mb-2">
        {label}
      </div>
      <div
        className="font-mono text-[24px] font-light leading-none tracking-[-0.02em]"
        style={{ color: color || "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}
      >
        {value}
      </div>
      {sub && (
        <div className="text-[11px] text-[var(--text-muted)] mt-2">{sub}</div>
      )}
    </div>
  );
}

interface ConfidenceGaugeKpiProps {
  label: string;
  value: number;
  className?: string;
}

function gaugeColor(v: number): string {
  if (v >= 0.7) return "#10b981";
  if (v >= 0.4) return "#f59e0b";
  return "#ef4444";
}

export function ConfidenceGaugeKpi({ label, value, className }: ConfidenceGaugeKpiProps) {
  if (value <= 0) {
    return <KpiCard label={label} value="—" className={className} />;
  }
  const pct = value * 100;
  const color = gaugeColor(value);
  const r = 20;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference - (circumference * Math.min(pct, 100)) / 100;

  return (
    <div className={cn("flex-1 px-6 py-4 flex flex-col items-center justify-center text-center", className)}>
      <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] mb-2">
        {label}
      </div>
      <div className="flex items-center gap-3">
        <svg width={46} height={46} viewBox="0 0 46 46" className="shrink-0 -rotate-90">
          <circle cx={23} cy={23} r={r} fill="none" stroke="var(--bg-overlay)" strokeWidth={3.5} />
          <circle
            cx={23} cy={23} r={r}
            fill="none"
            stroke={color}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.8s ease" }}
          />
        </svg>
        <div>
          <div
            className="font-mono text-[20px] font-light leading-none tracking-[-0.02em]"
            style={{ color, fontVariantNumeric: "tabular-nums" }}
          >
            {pct.toFixed(1)}%
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-1">
            {value >= 0.7 ? "High" : value >= 0.4 ? "Medium" : "Low"}
          </div>
        </div>
      </div>
    </div>
  );
}
