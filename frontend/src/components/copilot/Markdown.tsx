// ABOUTME: Shared lightweight markdown renderer for AI-generated text across copilot sections.
// ABOUTME: Handles headings, bold, italic, code, lists, horizontal rules, and block quotes.

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("***") && part.endsWith("***")) {
      return (
        <strong key={i} style={{ color: "var(--text-primary)", fontWeight: 700, fontStyle: "italic" }}>
          {part.slice(3, -3)}
        </strong>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} style={{ color: "var(--text-primary)", fontWeight: 600 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} style={{ fontStyle: "italic" }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          style={{
            padding: "1px 6px",
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 500,
            background: "var(--bg-overlay)",
            border: "1px solid var(--border-default)",
            color: "var(--text-primary)",
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("```")) {
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${i}`}
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: "var(--bg-base)",
              border: "1px solid var(--border-default)",
              fontSize: 12,
              fontFamily: "'JetBrains Mono', monospace",
              color: "var(--text-secondary)",
              overflowX: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              margin: "6px 0",
            }}
          >
            {codeLines.join("\n")}
          </pre>
        );
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    if (line.startsWith("# ")) {
      elements.push(
        <div
          key={i}
          style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginTop: i > 0 ? 12 : 0, marginBottom: 4 }}
        >
          {renderInline(line.slice(2))}
        </div>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <div
          key={i}
          style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginTop: 10, marginBottom: 4 }}
        >
          {renderInline(line.slice(3))}
        </div>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <div
          key={i}
          style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginTop: 8, marginBottom: 2 }}
        >
          {renderInline(line.slice(4))}
        </div>
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      elements.push(
        <div key={i} style={{ display: "flex", gap: 8, paddingLeft: 4, marginBottom: 2 }}>
          <span style={{ color: "var(--ai)", flexShrink: 0, marginTop: 1 }}>&#x2022;</span>
          <span style={{ flex: 1 }}>{renderInline(line.slice(2))}</span>
        </div>
      );
    } else if (line.match(/^\d+\.\s/)) {
      const match = line.match(/^(\d+)\.\s(.*)/);
      elements.push(
        <div key={i} style={{ display: "flex", gap: 8, paddingLeft: 4, marginBottom: 2 }}>
          <span style={{ color: "var(--ai)", flexShrink: 0, fontWeight: 600, fontSize: 12, marginTop: 1 }}>
            {match?.[1]}.
          </span>
          <span style={{ flex: 1 }}>{renderInline(match?.[2] ?? "")}</span>
        </div>
      );
    } else if (line.startsWith("> ")) {
      elements.push(
        <div
          key={i}
          style={{
            borderLeft: "2px solid var(--ai)",
            paddingLeft: 12,
            color: "var(--text-muted)",
            fontStyle: "italic",
            fontSize: 13,
            margin: "4px 0",
          }}
        >
          {renderInline(line.slice(2))}
        </div>
      );
    } else if (line.trim() === "---" || line.trim() === "***" || line.trim() === "___") {
      elements.push(
        <hr key={i} style={{ border: "none", borderTop: "1px solid var(--border-default)", margin: "8px 0" }} />
      );
    } else if (line.trim() === "") {
      elements.push(<div key={i} style={{ height: 6 }} />);
    } else {
      elements.push(
        <div key={i} style={{ marginBottom: 2 }}>
          {renderInline(line)}
        </div>
      );
    }
  }

  return (
    <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
      {elements}
    </div>
  );
}
