// ABOUTME: Shared API client for all backend HTTP calls.
// ABOUTME: Provides typed fetch wrappers for topology, alarms, metrics, incidents, copilot, and evaluation.

import type { Topology, Device } from "../types/topology";
import type { Alarm, AlarmStorm, DashboardMetrics } from "../types/alarm";
import type { Incident, TimelineEvent } from "../types/incident";
import type {
  Explanation,
  SeverityAssessment,
  TicketDraft,
  RunbookMatch,
  ChatResponse,
} from "../types/copilot";
import type {
  Scenario,
  ScenarioResult,
  EvalSummary,
  AIControl,
} from "../types/scenario";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export const topologyApi = {
  getTopology: () => request<Topology>("/topology/"),
  generate: () =>
    request<Topology>("/topology/generate", { method: "POST" }),
  getDevice: (id: string) => request<Device>(`/topology/devices/${id}`),
  getSubgraph: (center: string, hops = 2) =>
    request<Topology>(`/topology/subgraph?center=${center}&hops=${hops}`),
};

export const alarmsApi = {
  getAlarms: (params?: Record<string, string>) =>
    request<Alarm[]>(`/alarms/?${new URLSearchParams(params)}`),
  getStorms: () => request<AlarmStorm[]>("/alarms/storms/"),
  getStorm: (id: string) => request<AlarmStorm>(`/alarms/storms/${id}`),
};

export const metricsApi = {
  getDashboard: () => request<DashboardMetrics>("/metrics/dashboard"),
};

export const incidentsApi = {
  create: (stormId: string) =>
    request<Incident>("/incidents/", {
      method: "POST",
      body: JSON.stringify({ storm_id: stormId }),
    }),
  list: (status?: string) =>
    request<Incident[]>(`/incidents/${status ? `?status=${status}` : ""}`),
  get: (id: string) => request<Incident>(`/incidents/${id}`),
  approve: (id: string) =>
    request<Incident>(`/incidents/${id}/approve`, { method: "POST" }),
  reject: (id: string) =>
    request<Incident>(`/incidents/${id}/reject`, { method: "POST" }),
  escalate: (id: string) =>
    request<Incident>(`/incidents/${id}/escalate`, { method: "POST" }),
  getTimeline: (id: string) =>
    request<TimelineEvent[]>(`/incidents/${id}/timeline`),
};

export const copilotApi = {
  explain: (incidentId: string) =>
    request<Explanation>(`/copilot/explain/${incidentId}`, { method: "POST" }),
  severity: (incidentId: string) =>
    request<SeverityAssessment>(`/copilot/severity/${incidentId}`, {
      method: "POST",
    }),
  ticket: (incidentId: string) =>
    request<TicketDraft>(`/copilot/ticket/${incidentId}`, { method: "POST" }),
  runbooks: (deviceType: string, faultType: string) =>
    request<RunbookMatch[]>(
      `/copilot/runbooks?device_type=${encodeURIComponent(deviceType)}&fault_type=${encodeURIComponent(faultType)}`
    ),
  chat: (incidentId: string, message: string) =>
    request<ChatResponse>(`/copilot/chat/${incidentId}`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
};

export const scenariosApi = {
  list: () => request<Scenario[]>("/scenarios/"),
  get: (id: string) => request<Scenario>(`/scenarios/${id}`),
  run: (id: string) =>
    request<ScenarioResult>(`/scenarios/${id}/run`, { method: "POST" }),
  runAll: () =>
    request<ScenarioResult[]>("/scenarios/run-all", { method: "POST" }),
};

export const evaluationApi = {
  summary: () => request<EvalSummary>("/evaluation/summary/"),
  controls: () => request<AIControl[]>("/evaluation/controls/"),
};
