// ABOUTME: TypeScript interfaces for incidents, candidates, and timeline events.
// ABOUTME: Matches backend Pydantic schemas in schemas/incident.py.

import type { DeviceType } from "./topology";

export type IncidentStatus =
  | "investigating"
  | "awaiting_approval"
  | "approved"
  | "rejected"
  | "escalated";

export interface SignalScores {
  coverage: number;
  precision: number;
  time_first: number;
  silence: number;
  direct_evidence: number;
  change_correlation: number;
}

export interface Candidate {
  device_id: string;
  device_name: string;
  device_type: DeviceType;
  rank: number;
  score: number;
  confidence: number;
  signals: SignalScores;
}

export interface Incident {
  id: string;
  storm_id: string;
  status: IncidentStatus;
  candidates: Candidate[];
  top_candidate?: Candidate;
  alarm_count: number;
  affected_device_count: number;
  created_at: string;
  resolved_at?: string;
}

export interface TimelineEvent {
  id: string;
  incident_id: string;
  event_type: string;
  timestamp: string;
  description: string;
  metadata?: Record<string, unknown>;
}
