import { cn } from "../../lib/utils";

const variants: Record<string, string> = {
  default: "bg-[var(--bg-overlay)] text-[var(--text-secondary)] border-[var(--border-default)] shadow-[0_1px_2px_rgba(0,0,0,0.2)]",
  info: "bg-[var(--info-muted)] text-[var(--info)] border-[var(--info)]/20 shadow-[0_0_6px_rgba(59,130,246,0.1)]",
  success: "bg-[var(--success-muted)] text-[var(--success)] border-[var(--success)]/20 shadow-[0_0_6px_rgba(16,185,129,0.1)]",
  warning: "bg-[var(--warning-muted)] text-[var(--warning)] border-[var(--warning)]/20 shadow-[0_0_6px_rgba(245,158,11,0.1)]",
  critical: "bg-[var(--critical-muted)] text-[var(--critical)] border-[var(--critical)]/20 shadow-[0_0_6px_rgba(239,68,68,0.1)]",
  ai: "bg-[var(--ai-muted)] text-[var(--ai)] border-[var(--ai)]/20 shadow-[0_0_6px_rgba(167,139,250,0.1)]",
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof variants;
  icon?: React.ReactNode;
}

export function Badge({ variant = "default", icon, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md text-[11px] font-semibold uppercase tracking-[0.05em] border transition-colors",
        variants[variant],
        className,
      )}
      style={{ padding: '6px 14px' }}
      {...props}
    >
      {icon}
      {children}
    </span>
  );
}
