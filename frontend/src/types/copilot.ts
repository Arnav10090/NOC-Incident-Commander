// ABOUTME: TypeScript interfaces for the AI Copilot feature.
// ABOUTME: Matches backend Pydantic schemas in schemas/copilot.py.

export interface Explanation {
  incident_id: string;
  text: string;
  sources: string[];
  model: string;
  latency_ms: number;
}

export interface SeverityAssessment {
  incident_id: string;
  severity: string;
  reasoning: string;
  model: string;
}

export interface TicketDraft {
  title: string;
  description: string;
  impact: string;
  urgency: string;
  affected_cis: string[];
  recommended_actions: string[];
}

export interface RunbookMatch {
  title: string;
  excerpt: string;
  relevance_score: number;
  source: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  model?: string;
  latency_ms?: number;
}

export interface ChatResponse {
  incident_id: string;
  message: string;
  model: string;
  latency_ms: number;
}
