// ABOUTME: WebSocket hook for real-time alarm and metrics streaming.
// ABOUTME: Connects to /api/ws/alarms, dispatches events via callbacks, reconnects on drop.

import { useEffect, useRef, useCallback } from "react";
import type { Alarm, AlarmStorm, DashboardMetrics } from "../types/alarm";

interface WsMessage {
  type: string;
  data: unknown;
}

interface UseAlarmWebSocketOptions {
  onNewAlarm?: (alarm: Alarm) => void;
  onAlarmCleared?: (alarmId: string) => void;
  onStormDetected?: (storm: AlarmStorm) => void;
  onMetricsUpdate?: (metrics: DashboardMetrics) => void;
  enabled?: boolean;
}

export default function useAlarmWebSocket({
  onNewAlarm,
  onAlarmCleared,
  onStormDetected,
  onMetricsUpdate,
  enabled = true,
}: UseAlarmWebSocketOptions) {
  const wsAlarmRef = useRef<WebSocket | null>(null);
  const wsMetricsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const callbacksRef = useRef({
    onNewAlarm,
    onAlarmCleared,
    onStormDetected,
    onMetricsUpdate,
  });
  callbacksRef.current = {
    onNewAlarm,
    onAlarmCleared,
    onStormDetected,
    onMetricsUpdate,
  };

  const getWsUrl = useCallback((path: string) => {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}${path}`;
  }, []);

  const connectAlarms = useCallback(() => {
    if (wsAlarmRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(getWsUrl("/api/ws/alarms"));
    wsAlarmRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg: WsMessage = JSON.parse(event.data);
        switch (msg.type) {
          case "new_alarm":
            callbacksRef.current.onNewAlarm?.(msg.data as Alarm);
            break;
          case "alarm_cleared":
            callbacksRef.current.onAlarmCleared?.(
              (msg.data as { alarm_id: string }).alarm_id
            );
            break;
          case "storm_detected":
            callbacksRef.current.onStormDetected?.(msg.data as AlarmStorm);
            break;
        }
      } catch {
        // ignore malformed messages
      }
    };

    ws.onclose = () => {
      reconnectTimerRef.current = setTimeout(connectAlarms, 5000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [getWsUrl]);

  const connectMetrics = useCallback(() => {
    if (wsMetricsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(getWsUrl("/api/ws/metrics"));
    wsMetricsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg: WsMessage = JSON.parse(event.data);
        if (msg.type === "metrics_update") {
          callbacksRef.current.onMetricsUpdate?.(msg.data as DashboardMetrics);
        }
      } catch {
        // ignore malformed messages
      }
    };

    ws.onclose = () => {
      setTimeout(connectMetrics, 5000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [getWsUrl]);

  useEffect(() => {
    if (!enabled) return;

    connectAlarms();
    connectMetrics();

    return () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsAlarmRef.current?.close();
      wsMetricsRef.current?.close();
    };
  }, [enabled, connectAlarms, connectMetrics]);
}
