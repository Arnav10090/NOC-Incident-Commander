// ABOUTME: Small pill badge for AI metadata like model name or latency.
// ABOUTME: Used across copilot sections to show "mock", "342ms", etc.

interface AiBadgeProps {
  children: React.ReactNode;
  variant?: "default" | "accent";
}

export default function AiBadge({
  children,
  variant = "default",
}: AiBadgeProps) {
  const isAccent = variant === "accent";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 600,
        fontFamily: "'JetBrains Mono', monospace",
        color: isAccent ? "var(--ai)" : "var(--text-muted)",
        background: isAccent ? "var(--ai-muted)" : "var(--bg-overlay)",
        letterSpacing: "0.02em",
      }}
    >
      {children}
    </span>
  );
}
