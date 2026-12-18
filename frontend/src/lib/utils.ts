// ABOUTME: Shared utility functions for formatting, time calculations, and class merging.
// ABOUTME: Used across all components for consistent display and styling.

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

export function relativeTime(isoString: string): string {
  const diff = (Date.now() - new Date(isoString).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function severityColor(severity: string): string {
  switch (severity) {
    case "critical":
      return "var(--critical)";
    case "major":
      return "var(--warning)";
    case "minor":
      return "var(--info)";
    case "warning":
      return "var(--text-muted)";
    default:
      return "var(--text-secondary)";
  }
}

export function severityBg(severity: string): string {
  switch (severity) {
    case "critical":
      return "var(--critical-muted)";
    case "major":
      return "var(--warning-muted)";
    case "minor":
      return "var(--info-muted)";
    case "warning":
      return "var(--bg-overlay)";
    default:
      return "var(--bg-surface)";
  }
}
