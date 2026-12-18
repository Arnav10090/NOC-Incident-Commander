// ABOUTME: Shared lightweight markdown renderer for AI-generated text across copilot sections.
// ABOUTME: Handles headings, bold, italic, code, lists, tables, horizontal rules, and block quotes.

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

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  return /^\|[\s:|_\-]+\|$/.test(t) || (/^[\s:|_\-]+$/.test(t) && t.includes("|") && t.includes("-"));
}

function parseTableRow(line: string): string[] {
  return line
    .split("|")
    .map((cell) => cell.trim())
    .filter((_, i, arr) => i > 0 && i < arr.length - (line.endsWith("|") ? 1 : 0));
}

function renderTable(headerLine: string, bodyLines: string[], startKey: number): React.ReactNode {
  const headers = parseTableRow(headerLine);
  const rows = bodyLines.map((l) => parseTableRow(l));

  return (
    <div
      key={`table-${startKey}`}
      style={{
        margin: "8px 0",
        borderRadius: 8,
        overflow: "hidden",
        border: "1px solid var(--border-default)",
      }}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12,
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        <thead>
          <tr>
            {headers.map((h, j) => (
              <th
                key={j}
                style={{
                  padding: "8px 10px",
                  textAlign: "left",
                  fontWeight: 600,
                  fontSize: 11,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  background: "var(--bg-overlay)",
                  borderBottom: "1px solid var(--border-default)",
                }}
              >
                {renderInline(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  style={{
                    padding: "7px 10px",
                    color: "var(--text-secondary)",
                    borderBottom: ri < rows.length - 1 ? "1px solid rgba(255,255,255,0.03)" : "none",
                    background: ri % 2 === 0 ? "transparent" : "rgba(255,255,255,0.01)",
                  }}
                >
                  {renderInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function stripJsonBlocks(text: string): string {
  return text.replace(/```json\s*\n[\s\S]*?\n```/g, "").replace(/```\s*\n\{[\s\S]*?\}\n```/g, "");
}

export default function Markdown({ text }: { text: string }) {
  const cleaned = stripJsonBlocks(text);
  const lines = cleaned.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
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
      i++;
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      i++;
      continue;
    }

    // Table detection: current line has |, next line is a separator
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headerLine = line;
      i += 2; // skip header + separator
      const bodyLines: string[] = [];
      while (i < lines.length && lines[i].includes("|") && !isTableSeparator(lines[i])) {
        bodyLines.push(lines[i]);
        i++;
      }
      elements.push(renderTable(headerLine, bodyLines, i));
      continue;
    }

    // Skip stray separator lines
    if (isTableSeparator(line)) {
      i++;
      continue;
    }

    if (line.startsWith("# ")) {
      elements.push(
        <div key={i} style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginTop: i > 0 ? 12 : 0, marginBottom: 4 }}>
          {renderInline(line.slice(2))}
        </div>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <div key={i} style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginTop: 10, marginBottom: 4 }}>
          {renderInline(line.slice(3))}
        </div>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <div key={i} style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginTop: 8, marginBottom: 2 }}>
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
    i++;
  }

  return (
    <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
      {elements}
    </div>
  );
}
