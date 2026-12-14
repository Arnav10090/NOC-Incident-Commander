# Pradyumna — Feature C Backend: AI Copilot & Automation

> **Read `00-shared-backend.md` first.** Follow TDD strictly.
> Read the Build Status in CONTEXT.md — Features A and B must be
> COMPLETE before you integrate. Read Arnav's and Sarvesh's deviation notes.

## What you build

The LLM-powered layer: explanation generation, severity assessment,
ServiceNow ticket drafting, runbook retrieval, chat follow-ups,
and all 4 response validators. The LLM never makes root-cause
decisions — it only explains and assists.

## Files to create

```
backend/
  app/
    models/
      copilot.py                 ← Explanation, TicketDraft ORM models
    schemas/
      copilot.py                 ← Pydantic schemas (from CONTEXT.md contracts)
    api/
      copilot.py                 ← Copilot endpoints
    services/
      llm_workflow.py            ← LangGraph multi-step workflow
      llm_validators.py          ← 4 validators
      runbook_retriever.py       ← pgvector similarity search
  migrations/
    versions/
      003_copilot.py             ← Migration for explanations, ticket_drafts
  tests/
    test_llm_validators.py
    test_llm_workflow.py
    test_runbook_retriever.py
    test_api_copilot.py
  runbooks/                      ← Sample runbook markdown files for retrieval
    core-router-failover.md
    switch-replacement.md
    link-flap-troubleshoot.md
    power-feed-recovery.md
    olt-restart-procedure.md
```

Also update (append only):
- `app/api/router.py` — add copilot router
- `frontend/src/lib/api.ts` — add copilotApi
- `frontend/src/types/copilot.ts` — create type file

## Service: llm_workflow.py

LangGraph multi-step workflow. Each step is a node in the graph.

```python
from langgraph.graph import StateGraph, END
from portkey_ai import Portkey

# Workflow state
class CopilotState(TypedDict):
    incident_id: str
    incident: Incident
    candidates: list[Candidate]
    topology_subgraph: Topology
    alarms: list[Alarm]
    explanation: str | None
    severity: SeverityAssessment | None
    ticket: TicketDraft | None
    runbooks: list[RunbookMatch]
    errors: list[str]

def build_workflow() -> StateGraph:
    """
    Build the LangGraph workflow:

    gather_context → generate_explanation → assess_severity → draft_ticket → retrieve_runbooks → END

    Each step:
    1. Calls the LLM via Portkey
    2. Validates the response
    3. Updates the state
    4. If validation fails, adds to errors (does NOT retry endlessly)
    """

async def gather_context(state: CopilotState) -> CopilotState:
    """
    Load from APIs (already built by Arnav and Sarvesh):
    - Incident with candidates from /api/incidents/{id}
    - Topology subgraph from /api/topology/subgraph
    - Alarms from /api/alarms?storm_id=...
    """

async def generate_explanation(state: CopilotState) -> CopilotState:
    """
    Prompt the LLM with:
    - Top candidate and its signal scores
    - List of alarming devices and their alarms
    - Topology structure (which devices connect to which)
    - Ask for a natural language explanation

    Validate with hallucination_guard before accepting.
    """

async def assess_severity(state: CopilotState) -> CopilotState:
    """
    Prompt the LLM with:
    - Number of affected devices
    - Types of affected devices (core vs edge)
    - Alarm severity distribution
    - Ask for P1-P4 severity with reasoning

    Cross-check: if >50% alarms are critical AND core device affected → must be P1.
    """

async def draft_ticket(state: CopilotState) -> CopilotState:
    """
    Prompt the LLM to generate a ServiceNow-format ticket:
    - Title (concise, includes root cause device)
    - Description (what happened, root cause, evidence)
    - Impact / Urgency
    - Affected CIs (device list)
    - Recommended actions

    Validate with format_validator.
    """

async def retrieve_runbooks(state: CopilotState) -> CopilotState:
    """
    Use pgvector similarity search (NOT the LLM) to find relevant
    runbooks based on the root cause device type and fault type.
    """
```

### Portkey configuration

```python
portkey = Portkey(
    api_key=settings.portkey_api_key,
    # Route to Claude via Portkey
    provider="anthropic",
    # Or use virtual key configured in Portkey dashboard
)

# All LLM calls go through Portkey for:
# - Cost tracking
# - Rate limiting
# - Fallback (if primary model fails, try secondary)
# - Logging
```

## Service: llm_validators.py

Four validators that check every LLM response before it's returned.

```python
def hallucination_guard(
    explanation: str,
    valid_device_ids: set[str],
    valid_device_names: set[str],
    valid_alarm_types: set[str],
) -> tuple[bool, list[str]]:
    """
    Check that the explanation only references real data.

    Scan the explanation text for device names and IDs.
    If any referenced device is NOT in valid_device_ids/names → fail.

    Returns (passed: bool, violations: list of fabricated references)
    """

def format_validator(
    ticket: dict,
) -> tuple[bool, list[str]]:
    """
    Check that the ticket draft has all required fields with valid values.

    Required: title (non-empty), description (non-empty),
              impact (1-High|2-Medium|3-Low), urgency (same),
              affected_cis (non-empty list), recommended_actions (non-empty list)

    Returns (passed: bool, missing_or_invalid: list of field names)
    """

def confidence_guard(
    response_text: str,
    model_confidence: float | None,
    threshold: float = 0.5,
) -> tuple[bool, str]:
    """
    Flag low-confidence LLM responses for review.

    Checks:
    - If model reports confidence metadata < threshold → flag
    - If response contains hedging phrases ("I'm not sure", "possibly",
      "it might be") beyond a threshold count → flag

    Returns (passed: bool, reason: str)
    """

def token_budget(
    response_text: str,
    max_tokens: int = 2000,
) -> tuple[bool, int]:
    """
    Check response isn't unreasonably long (possible runaway generation).
    Rough estimate: 1 token ≈ 4 chars.

    Returns (passed: bool, estimated_tokens: int)
    """
```

## Service: runbook_retriever.py

```python
class RunbookRetriever:
    async def load_runbooks(self, runbook_dir: str = "runbooks/"):
        """
        Load markdown files from runbook_dir.
        Generate embeddings and store in pgvector.
        Called once at startup.
        """

    async def search(
        self,
        device_type: str,
        fault_type: str,
        limit: int = 3,
    ) -> list[RunbookMatch]:
        """
        Search runbooks by similarity to "{device_type} {fault_type}".
        Returns top-N matches with title, excerpt, relevance score, source.
        """
```

**Sample runbook files** — create 5 realistic runbook markdown files in
`runbooks/` directory. Each ~200 words with:
- Title
- Symptoms
- Root cause
- Steps to resolve
- Escalation path

## API endpoints

```python
# api/copilot.py

@router.post("/explain/{incident_id}", response_model=Explanation)
async def explain(incident_id: str, db: AsyncSession = Depends(get_db)):
    """
    Generate AI explanation for the incident's root-cause analysis.
    Runs the LLM workflow gather_context → generate_explanation.
    Validates with hallucination guard before returning.
    """

@router.post("/severity/{incident_id}", response_model=SeverityAssessment)
async def assess_severity(incident_id: str, db: AsyncSession = Depends(get_db)):
    """
    AI severity assessment for the incident.
    Returns P1-P4 with reasoning.
    """

@router.post("/ticket/{incident_id}", response_model=TicketDraft)
async def draft_ticket(incident_id: str, db: AsyncSession = Depends(get_db)):
    """
    Generate ServiceNow ticket draft.
    Validates with format_validator.
    """

@router.get("/runbooks", response_model=list[RunbookMatch])
async def get_runbooks(
    device_type: str,
    fault_type: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieve relevant runbooks via pgvector similarity search.
    """

@router.post("/chat/{incident_id}", response_model=ChatResponse)
async def chat(
    incident_id: str,
    body: ChatMessage,
    db: AsyncSession = Depends(get_db),
):
    """
    Follow-up Q&A about the incident.
    Uses incident context + conversation history.
    """
```

## TDD — Tests to write FIRST

### test_llm_validators.py

```python
class TestHallucinationGuard:
    def test_valid_explanation_passes(self):
        """Explanation mentioning only real devices → pass."""

    def test_fabricated_device_fails(self):
        """Explanation mentioning 'Router-X99' not in topology → fail."""

    def test_empty_explanation_passes(self):
        """Empty text has no hallucinations → pass."""

class TestFormatValidator:
    def test_complete_ticket_passes(self):
        """Ticket with all required fields → pass."""

    def test_missing_title_fails(self):
        """Ticket with empty title → fail, reports 'title'."""

    def test_invalid_impact_fails(self):
        """Impact = 'Very High' (not in enum) → fail."""

class TestConfidenceGuard:
    def test_confident_response_passes(self):
        """Clear, assertive text → pass."""

    def test_hedging_response_flags(self):
        """Text with many 'possibly', 'might be' → fail."""

class TestTokenBudget:
    def test_short_response_passes(self):
        """200-word response → pass."""

    def test_very_long_response_fails(self):
        """10000-word response → fail."""
```

### test_llm_workflow.py

```python
class TestWorkflow:
    async def test_gather_context_loads_data(self):
        """Context step populates incident, candidates, topology, alarms."""

    async def test_explanation_generated(self):
        """Explanation step produces non-empty markdown text."""

    async def test_severity_in_valid_range(self):
        """Severity is P1, P2, P3, or P4."""

    async def test_ticket_has_required_fields(self):
        """Ticket draft has title, description, impact, urgency, CIs, actions."""

    async def test_full_workflow_runs(self):
        """All 5 steps execute in order and produce valid state."""
```

### test_runbook_retriever.py

```python
class TestRunbookRetriever:
    async def test_search_returns_results(self):
        """Search for 'router link_down' returns relevant runbooks."""

    async def test_relevance_ordering(self):
        """Results ordered by relevance score descending."""

    async def test_limit_respected(self):
        """limit=2 returns at most 2 results."""
```

## Postman testing checklist

```
Prerequisites: Feature A and B backends running. At least one incident exists.

1. POST http://localhost:8000/api/copilot/explain/{incident_id}
   Expected: 200, Explanation with markdown text, sources list, model name

2. POST http://localhost:8000/api/copilot/severity/{incident_id}
   Expected: 200, SeverityAssessment with P1-P4 and reasoning

3. POST http://localhost:8000/api/copilot/ticket/{incident_id}
   Expected: 200, TicketDraft with all fields populated

4. GET http://localhost:8000/api/copilot/runbooks?device_type=router&fault_type=link_down
   Expected: 200, list of RunbookMatch objects

5. POST http://localhost:8000/api/copilot/chat/{incident_id}
   Body: {"message": "Why do you think this device is the root cause?"}
   Expected: 200, ChatResponse with contextual answer
```

## LLM-related notes

- If Portkey/LLM API keys are not configured, the endpoints should return
  mock responses (pre-written explanation text, ticket template) with
  `model: "mock"`. This lets testing proceed without API keys.
- Track LLM cost: Portkey provides cost metadata in responses. Log it.
- All prompts should include: "You are explaining root-cause analysis
  results. Only reference devices and alarms that exist in the provided
  data. Do not fabricate information."
