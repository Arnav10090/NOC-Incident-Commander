// ABOUTME: Animated skeleton loading placeholder for copilot sections.
// ABOUTME: Shows pulsing bars while AI-generated content is being fetched.

interface SkeletonBlockProps {
  lines?: number;
}

export default function SkeletonBlock({ lines = 3 }: SkeletonBlockProps) {
  const widths = ["100%", "85%", "70%", "90%", "60%"];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          style={{
            height: 14,
            borderRadius: 4,
            background: "var(--bg-overlay)",
            width: widths[i % widths.length],
            animation: "pulse 1.5s ease-in-out infinite",
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
    </div>
  );
}
