// ABOUTME: Data fetching hooks for incidents, single incident detail, and timeline.
// ABOUTME: Provides loading/error states and refetch capability for incident pages.

import { useState, useEffect, useCallback } from "react";
import type { Incident, TimelineEvent } from "../types/incident";
import type { Topology } from "../types/topology";
import { incidentsApi, topologyApi } from "../lib/api";

export function useIncidentList(statusFilter?: string) {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    try {
      setLoading(true);
      const data = await incidentsApi.list(statusFilter);
      setIncidents(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch incidents");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return { incidents, loading, error, refetch: fetch };
}

export function useIncidentDetail(incidentId: string | undefined) {
  const [incident, setIncident] = useState<Incident | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [subgraph, setSubgraph] = useState<Topology | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!incidentId) return;
    try {
      setLoading(true);
      const [incRes, tlRes] = await Promise.allSettled([
        incidentsApi.get(incidentId),
        incidentsApi.getTimeline(incidentId),
      ]);

      if (incRes.status === "fulfilled") {
        setIncident(incRes.value);
        const topCandidate = incRes.value.top_candidate;
        if (topCandidate) {
          try {
            const topo = await topologyApi.getSubgraph(topCandidate.device_id, 2);
            setSubgraph(topo);
          } catch {
            /* subgraph is optional */
          }
        }
      } else {
        setError(incRes.reason?.message || "Incident not found");
      }

      if (tlRes.status === "fulfilled") setTimeline(tlRes.value);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch incident");
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  const refetchSubgraph = useCallback(async (deviceId: string) => {
    try {
      const topo = await topologyApi.getSubgraph(deviceId, 2);
      setSubgraph(topo);
    } catch {
      /* non-critical */
    }
  }, []);

  const refetchTimeline = useCallback(async () => {
    if (!incidentId) return;
    try {
      const tl = await incidentsApi.getTimeline(incidentId);
      setTimeline(tl);
    } catch {
      /* non-critical */
    }
  }, [incidentId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return {
    incident,
    setIncident,
    timeline,
    subgraph,
    loading,
    error,
    refetch: fetchAll,
    refetchSubgraph,
    refetchTimeline,
  };
}
