import { forwardRef } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "../../lib/utils";

const variants: Record<string, string> = {
  primary: "bg-[#2563eb] text-white/95 hover:bg-[#3b82f6] active:bg-[#1d4ed8]",
  success: "bg-[#059669] text-white/95 hover:bg-[#10b981] active:bg-[#047857]",
  warning: "bg-[#d97706] text-white/95 hover:bg-[#f59e0b] active:bg-[#b45309]",
  danger: "bg-[#dc2626] text-white/95 hover:bg-[#ef4444] active:bg-[#b91c1c]",
  ghost: [
    "bg-transparent text-[var(--text-secondary)]",
    "border border-[var(--border-default)]",
    "hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]",
    "active:bg-[var(--bg-overlay)]",
  ].join(" "),
  "ghost-success": [
    "bg-transparent text-[#34d399]",
    "border border-[#34d399]/30",
    "hover:bg-[#10b981]/10 hover:border-[#34d399]/50",
    "active:bg-[#10b981]/15",
  ].join(" "),
  "ghost-warning": [
    "bg-transparent text-[#fbbf24]",
    "border border-[#fbbf24]/30",
    "hover:bg-[#f59e0b]/10 hover:border-[#fbbf24]/50",
    "active:bg-[#f59e0b]/15",
  ].join(" "),
  "ghost-danger": [
    "bg-transparent text-[#f87171]",
    "border border-[#f87171]/30",
    "hover:bg-[#ef4444]/10 hover:border-[#f87171]/50",
    "active:bg-[#ef4444]/15",
  ].join(" "),
  "ghost-ai": [
    "bg-gradient-to-r from-[var(--ai-muted)] to-[var(--ai)]/[0.08] text-[var(--ai)]",
    "border border-[var(--ai)]/25",
    "shadow-[0_0_12px_rgba(167,139,250,0.12)]",
    "hover:border-[var(--ai)]/50 hover:shadow-[0_0_16px_rgba(167,139,250,0.22)] hover:from-[var(--ai)]/[0.12] hover:to-[var(--ai)]/[0.06]",
    "active:shadow-[0_0_8px_rgba(167,139,250,0.15)]",
  ].join(" "),
};

const sizes: Record<string, string> = {
  sm: "h-8 px-3 text-[12px] gap-1.5 rounded-md",
  md: "h-9 px-4 text-[13px] gap-2 rounded-md",
  lg: "h-10 px-5 text-[13px] gap-2 rounded-lg",
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", asChild, className, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer select-none",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--info)]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-deepest)]",
          "disabled:opacity-30 disabled:pointer-events-none",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
