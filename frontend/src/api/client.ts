import type { Heatmap, Place, Plan, Trip } from "./types";

const BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  readonly fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.fields = fields;
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/api/${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Could not reach the server. Check your connection and try again.");
  }
  if (response.ok) return (await response.json()) as T;
  const body = (await response.json().catch(() => ({}))) as Partial<ApiError>;
  throw new ApiError(
    body.message ?? "Something went wrong on the server. Try again shortly.",
    body.fields,
  );
}

function post<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q: query });
  return (await request<{ places: Place[] }>(`places?${params}`, { signal })).places;
}

export function requestPlan(trip: Trip, signal: AbortSignal): Promise<Plan> {
  const point = ({ lat, lon }: Place) => ({ lat, lon });
  return post(
    "plans",
    {
      origin: point(trip.origin),
      destination: point(trip.destination),
      departure: trip.departure,
      load_lb: trip.loadLb,
      interval_miles: trip.interval,
    },
    signal,
  );
}

export function requestHeatmap(
  points: { lat: number; lon: number }[],
  departure: string,
  loadLb: number,
  signal: AbortSignal,
): Promise<Heatmap> {
  return post("heatmaps", { points, departure, load_lb: loadLb }, signal);
}

/** The free host sleeps when idle. An early request lets it start while the form is filled in. */
export function wakeServer(): void {
  fetch(`${BASE_URL}/api/health`).catch(() => undefined);
}
