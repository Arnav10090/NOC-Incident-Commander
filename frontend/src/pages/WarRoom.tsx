// ABOUTME: War Room dashboard page — the main 24/7 NOC monitoring screen.
// ABOUTME: Composes KPI strip, alarm feed, topology graph, active incidents, and timeline.

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import type { Topology } from "../types/topology";
import type { Alarm, DashboardMetrics } from "../types/alarm";
import type { Incident } from "../types/incident";
import { topologyApi, alarmsApi, metricsApi, incidentsApi } from "../lib/api";
import useAlarmWebSocket from "../hooks/useAlarmWebSocket";
import KpiStrip from "../components/war-room/KpiStrip";
import AlarmFeed from "../components/war-room/AlarmFeed";
import TopologyGraph from "../components/war-room/TopologyGraph";
import ActiveIncidents from "../components/war-room/ActiveIncidents";
import Timeline from "../components/war-room/Timeline";

export default function WarRoom() {
  const [topology, setTopology] = useState<Topology | null>(null);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [prevMetrics, setPrevMetrics] = useState<DashboardMetrics | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [stormFlash, setStormFlash] = useState(false);
  const prevStormCountRef = useRef<number>(0);

  useAlarmWebSocket({
    onNewAlarm: (alarm) => {
      setAlarms((prev) => [alarm, ...prev]);
    },
    onAlarmCleared: (alarmId) => {
      setAlarms((prev) => prev.filter((a) => a.id !== alarmId));
    },
    onStormDetected: () => {
      setStormFlash(true);
      setTimeout(() => setStormFlash(false), 2000);
    },
    onMetricsUpdate: (newMetrics) => {
      setMetrics((prev) => {
        if (prev) setPrevMetrics(prev);
        return newMetrics;
      });
    },
  });

  const fetchData = useCallback(async () => {
    try {
      const [topoRes, alarmsRes, metricsRes, incRes] =
        await Promise.allSettled([
          topologyApi.getTopology(),
          alarmsApi.getAlarms(),
          metricsApi.getDashboard(),
          incidentsApi.list(),
        ]);

      if (topoRes.status === "fulfilled") setTopology(topoRes.value);
      if (alarmsRes.status === "fulfilled") {
        const sorted = alarmsRes.value.sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        setAlarms(sorted);
      }
      if (metricsRes.status === "fulfilled") {
        setMetrics((prev) => {
          if (prev) setPrevMetrics(prev);
          return metricsRes.value;
        });

        const newStormCount = metricsRes.value.active_storms ?? 0;
        if (newStormCount > prevStormCountRef.current) {
          setStormFlash(true);
          setTimeout(() => setStormFlash(false), 2000);
        }
        prevStormCountRef.current = newStormCount;
      }
      if (incRes.status === "fulfilled") setIncidents(incRes.value.filter(i => i.status !== "approved" && i.status !== "rejected"));

      const allFailed = [topoRes, alarmsRes, metricsRes, incRes].every(
        (r) => r.status === "rejected"
      );
      if (allFailed) {
        setError("Cannot reach backend. Is Docker running?");
      } else {
        setError(null);
      }
    } catch {
      setError("Failed to fetch data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 8,
        background: "var(--bg-deepest)",
        overflow: "hidden",
      }}
    >
      {/* Error banner */}
      {error && (
        <div
          style={{
            padding: "8px 16px",
            background: "var(--critical-muted)",
            border: "1px solid var(--critical)",
            borderRadius: 4,
            color: "var(--critical)",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <KpiStrip
        metrics={metrics}
        prevMetrics={prevMetrics}
        loading={loading}
        stormFlash={stormFlash}
      />

      {/* Middle: Alarm Feed | Topology | Active Incidents */}
      <div style={{ flex: 1, display: "flex", gap: 8, minHeight: 0 }}>
        <AlarmFeed
          alarms={alarms}
          loading={loading}
          onSelectDevice={setSelectedDevice}
        />
        <TopologyGraph
          topology={topology}
          loading={loading}
          selectedDevice={selectedDevice}
        />
        <ActiveIncidents incidents={incidents} loading={loading} />
      </div>

      {/* Timeline */}
      <Timeline metrics={metrics} loading={loading} />
    </motion.div>
  );
}
