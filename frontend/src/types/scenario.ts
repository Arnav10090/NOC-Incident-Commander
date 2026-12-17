// ABOUTME: TypeScript interfaces for scenarios, evaluation metrics, and AI controls.
// ABOUTME: Matches backend Pydantic schemas in schemas/scenario.py.

import type { AlarmSeverity } from "./alarm";
import type { Topology } from "./topology";
import type { Candidate } from "./incident";

export interface FaultSpec {
  device_id: string;
  fault_type: string;
  alarms: Array<{ alarm_type: string; severity: AlarmSeverity }>;
}

export interface Scenario {
  id: string;
  name: string;
  category: string;
  description: string;
  difficulty: string;
  topology_override?: Topology;
  faults: FaultSpec[];
  ground_truth: string[];
}

export interface ScenarioResult {
  scenario_id: string;
  top1_match: boolean;
  top3_match: boolean;
  mrr: number;
  confidence: number;
  time_ms: number;
  candidates: Candidate[];
}

export interface CalibrationBucket {
  predicted: number;
  actual: number;
  count: number;
}

export interface EvalSummary {
  top1_accuracy: number;
  top3_accuracy: number;
  mean_mrr: number;
  mean_mttr_ms: number;
  calibration_error: number;
  by_category: Record<string, Record<string, number>>;
  baselines: Record<string, Record<string, number>>;
  calibration_buckets: CalibrationBucket[];
}

export interface AIControl {
  id: string;
  name: string;
  description: string;
  status: string;
  evidence: string;
  last_verified: string;
}
