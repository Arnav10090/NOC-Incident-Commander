# ABOUTME: Retrieves relevant runbooks by keyword similarity search.
# ABOUTME: Loads markdown runbook files and scores them against device type and fault type queries.

import os
import re

from app.schemas.copilot import RunbookMatch


class _Runbook:
    __slots__ = ("title", "content", "device_types", "fault_types", "source")

    def __init__(self, title: str, content: str, device_types: list[str],
                 fault_types: list[str], source: str):
        self.title = title
        self.content = content
        self.device_types = device_types
        self.fault_types = fault_types
        self.source = source


class RunbookRetriever:
    def __init__(self):
        self._runbooks: list[_Runbook] = []

    @property
    def runbook_count(self) -> int:
        return len(self._runbooks)

    def load_runbooks(self, runbook_dir: str = "runbooks/"):
        """Load markdown files from runbook_dir and parse metadata."""
        self._runbooks.clear()
        if not os.path.isdir(runbook_dir):
            return

        for filename in sorted(os.listdir(runbook_dir)):
            if not filename.endswith(".md"):
                continue

            filepath = os.path.join(runbook_dir, filename)
            with open(filepath, encoding="utf-8") as f:
                content = f.read()

            title = self._extract_title(content, filename)
            device_types = self._extract_metadata(content, "Device type")
            fault_types = self._extract_metadata(content, "Fault type")

            self._runbooks.append(_Runbook(
                title=title,
                content=content,
                device_types=device_types,
                fault_types=fault_types,
                source=filename,
            ))

    def search(
        self,
        device_type: str,
        fault_type: str,
        limit: int = 3,
    ) -> list[RunbookMatch]:
        """Score and rank runbooks by relevance to the query."""
        scored: list[tuple[float, _Runbook]] = []

        query_device = device_type.lower().replace("_", " ")
        query_fault = fault_type.lower().replace("_", " ")

        for rb in self._runbooks:
            score = self._score(rb, query_device, query_fault)
            if score > 0:
                scored.append((score, rb))

        scored.sort(key=lambda x: x[0], reverse=True)

        results = []
        for score, rb in scored[:limit]:
            max_score = 2.0
            normalized = min(score / max_score, 1.0)
            excerpt = self._extract_excerpt(rb.content)
            results.append(RunbookMatch(
                title=rb.title,
                excerpt=excerpt,
                relevance_score=round(normalized, 3),
                source=rb.source,
            ))
        return results

    def _score(self, rb: _Runbook, query_device: str, query_fault: str) -> float:
        """Score a runbook against the query terms."""
        score = 0.0

        rb_device_types = [d.lower().replace("_", " ") for d in rb.device_types]
        if query_device in rb_device_types:
            score += 1.0
        elif query_device in rb.content.lower():
            score += 0.3

        rb_fault_types = [f.lower().replace("_", " ") for f in rb.fault_types]
        if query_fault in rb_fault_types:
            score += 1.0
        elif query_fault in rb.content.lower():
            score += 0.3

        return score

    @staticmethod
    def _extract_title(content: str, filename: str) -> str:
        for line in content.splitlines():
            line = line.strip()
            if line.startswith("# "):
                return line[2:].strip()
        return filename.replace(".md", "").replace("-", " ").title()

    @staticmethod
    def _extract_metadata(content: str, field_name: str) -> list[str]:
        pattern = rf"\*\*{re.escape(field_name)}:\*\*\s*(.+)"
        match = re.search(pattern, content, re.IGNORECASE)
        if not match:
            return []
        raw = match.group(1).strip()
        return [t.strip() for t in re.split(r"[,;]", raw) if t.strip()]

    @staticmethod
    def _extract_excerpt(content: str, max_length: int = 300) -> str:
        """Extract the first meaningful paragraph as an excerpt."""
        lines = content.splitlines()
        paragraph_lines = []
        in_paragraph = False

        for line in lines:
            stripped = line.strip()
            if stripped.startswith("#") or stripped.startswith("**"):
                if in_paragraph and paragraph_lines:
                    break
                continue
            if stripped == "":
                if in_paragraph and paragraph_lines:
                    break
                continue
            if stripped.startswith("-") or stripped.startswith("1."):
                if in_paragraph and paragraph_lines:
                    break
                continue

            in_paragraph = True
            paragraph_lines.append(stripped)

        text = " ".join(paragraph_lines)
        if len(text) > max_length:
            text = text[:max_length].rsplit(" ", 1)[0] + "..."
        return text if text else "No excerpt available."
