// ABOUTME: Shared in-memory store for scenario run results across pages.
// ABOUTME: Allows ScenarioLab results to persist when navigating to Evaluation.

import { useSyncExternalStore, useCallback } from "react";
import type { ScenarioResult } from "../types/scenario";

type Listener = () => void;

let results = new Map<string, ScenarioResult>();
const listeners = new Set<Listener>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return results;
}

export function setScenarioResult(result: ScenarioResult) {
  const next = new Map(results);
  next.set(result.scenario_id, result);
  results = next;
  emitChange();
}

export function setScenarioResults(batch: ScenarioResult[]) {
  const next = new Map(results);
  for (const r of batch) {
    next.set(r.scenario_id, r);
  }
  results = next;
  emitChange();
}

export function useScenarioResults() {
  const store = useSyncExternalStore(subscribe, getSnapshot);

  const updateOne = useCallback((result: ScenarioResult) => {
    setScenarioResult(result);
  }, []);

  const updateBatch = useCallback((batch: ScenarioResult[]) => {
    setScenarioResults(batch);
  }, []);

  return { results: store, updateOne, updateBatch };
}
