import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, requestHeatmap, requestPlan } from "../api/client";
import type { Heatmap, Plan, Trip } from "../api/types";
import { corridorPoints } from "../lib/geometry";

interface State {
  status: "idle" | "loading" | "ready" | "failed";
  trip: Trip | null;
  plan: Plan | null;
  error: ApiError | null;
  heatmap: Heatmap | null;
  heatmapError: string | null;
}

const INITIAL: State = {
  status: "idle",
  trip: null,
  plan: null,
  error: null,
  heatmap: null,
  heatmapError: null,
};

const toApiError = (error: unknown) =>
  error instanceof ApiError ? error : new ApiError("Something went wrong. Try again shortly.");

/** Loads the plan first so routes appear at once, then the heavier heatmap. */
export function useTripPlan() {
  const [state, setState] = useState(INITIAL);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  const begin = () => {
    active.current?.abort();
    active.current = new AbortController();
    return active.current.signal;
  };

  const loadHeatmap = useCallback(async (plan: Plan, signal: AbortSignal) => {
    setState((current) => ({ ...current, heatmapError: null }));
    try {
      const points = corridorPoints(plan.routes);
      const heatmap = await requestHeatmap(points, plan.departure, plan.load_lb, signal);
      if (!signal.aborted) setState((current) => ({ ...current, heatmap }));
    } catch (error) {
      if (signal.aborted) return;
      setState((current) => ({ ...current, heatmapError: toApiError(error).message }));
    }
  }, []);

  const submit = useCallback(
    async (trip: Trip) => {
      const signal = begin();
      setState((current) => ({ ...current, status: "loading", error: null }));
      try {
        const plan = await requestPlan(trip, signal);
        if (signal.aborted) return;
        setState({ ...INITIAL, status: "ready", trip, plan });
        await loadHeatmap(plan, signal);
      } catch (error) {
        if (signal.aborted) return;
        setState({ ...INITIAL, status: "failed", error: toApiError(error) });
      }
    },
    [loadHeatmap],
  );

  const retryHeatmap = useCallback(() => {
    if (state.plan) void loadHeatmap(state.plan, begin());
  }, [state.plan, loadHeatmap]);

  return { ...state, submit, retryHeatmap };
}
