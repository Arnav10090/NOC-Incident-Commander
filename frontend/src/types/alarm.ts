// ABOUTME: TypeScript interfaces for alarms, storms, and dashboard metrics.
// ABOUTME: Matches backend Pydantic schemas in schemas/alarm.py and schemas/metrics.py.

export type AlarmSeverity = "critical" | "major" | "minor" | "warning";

export interface Alarm {
  id: string;
  device_id: string;
  alarm_type: string;
  severity: AlarmSeverity;
  timestamp: string;
  cleared: boolean;
  description: string;
}

export interface AlarmStorm {
  id: string;
  alarm_ids: string[];
  device_ids: string[];
  start_time: string;
  end_time?: string;
}

export interface DashboardMetrics {
  active_storms: number;
  total_alarms: number;
  affected_devices: number;
  alarm_rate: number;
  alarm_rate_history: Array<{ timestamp: string; rate: number }>;
  mean_duration_seconds: number;
}

export type WsAlarmMessage =
  | { type: "new_alarm"; data: Alarm }
  | { type: "alarm_cleared"; data: { alarm_id: string } }
  | { type: "storm_detected"; data: AlarmStorm };

export type WsMetricsMessage = {
  type: "metrics_update";
  data: DashboardMetrics;
};
