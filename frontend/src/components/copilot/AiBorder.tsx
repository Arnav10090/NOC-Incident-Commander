// ABOUTME: Wrapper component that adds a 2px violet left border to AI-generated content.
// ABOUTME: Border changes to --info color when the content has been edited by an engineer.

interface AiBorderProps {
  children: React.ReactNode;
  edited?: boolean;
  style?: React.CSSProperties;
}

export default function AiBorder({
  children,
  edited = false,
  style,
}: AiBorderProps) {
  return (
    <div
      style={{
        borderLeft: `2px solid ${edited ? "var(--info)" : "var(--ai)"}`,
        paddingLeft: 12,
        transition: "border-color 0.2s",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
