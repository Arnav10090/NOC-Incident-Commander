# ABOUTME: Pydantic schemas for the AI Copilot feature endpoints.
# ABOUTME: Covers explanations, severity, ticket drafts, runbooks, and chat.

from pydantic import BaseModel


class Explanation(BaseModel):
    incident_id: str
    text: str
    sources: list[str]
    model: str
    latency_ms: int


class SeverityAssessment(BaseModel):
    incident_id: str
    severity: str
    reasoning: str
    model: str


class TicketDraft(BaseModel):
    title: str
    description: str
    impact: str
    urgency: str
    affected_cis: list[str]
    recommended_actions: list[str]


class RunbookMatch(BaseModel):
    title: str
    excerpt: str
    relevance_score: float
    source: str


class ChatMessage(BaseModel):
    message: str


class ChatResponse(BaseModel):
    incident_id: str
    message: str
    model: str
    latency_ms: int
