import type { Checkpoint, Heatmap, Place, Plan, RiskLevel, Route, Trip } from "../api/types";

export const seattle: Place = {
  name: "Seattle",
  detail: "Washington, United States",
  lat: 47.6,
  lon: -122.33,
  timezone: "America/Los_Angeles",
};

export const spokane: Place = { ...seattle, name: "Spokane", lat: 47.66, lon: -117.42 };

export const trip: Trip = {
  origin: seattle,
  destination: spokane,
  departure: "2030-01-10T08:00",
  loadLb: 42_000,
  interval: 25,
};

export function makeCheckpoint(change: Partial<Checkpoint> = {}): Checkpoint {
  return {
    mile: 0,
    lat: 47,
    lon: -122,
    eta: "2030-01-10T16:00:00Z",
    timezone: "America/Los_Angeles",
    level: "low",
    causes: [],
    raised_by_load: false,
    wind_mph: 8.4,
    gust_mph: 14.6,
    rain_in_per_hour: 0,
    snow_in_per_hour: 0,
    ...change,
  };
}

export function makeRoute(id: string, change: Partial<Route> = {}): Route {
  const none: Record<RiskLevel, number> = { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 };
  return {
    id,
    name: `I-${id.charCodeAt(0)}`,
    distance_miles: 100,
    duration_minutes: 120,
    arrival: "2030-01-10T18:00:00Z",
    arrival_timezone: "America/Los_Angeles",
    worst_level: "high",
    average_risk: 0.5,
    miles_by_level: { ...none, low: 75, high: 25 },
    line: {
      coordinates: [
        [-122, 47],
        [-121, 47],
        [-120, 48],
      ],
      minutes: [0, 60, 120],
      segments: [
        { level: "low", start: 0, end: 1 },
        { level: "high", start: 1, end: 2 },
      ],
    },
    checkpoints: [
      makeCheckpoint(),
      makeCheckpoint({ mile: 50, lon: -121 }),
      makeCheckpoint({
        mile: 100,
        lat: 48,
        lon: -120,
        level: "high",
        causes: ["snow"],
        snow_in_per_hour: 1.4,
      }),
    ],
    ...change,
  };
}

export const plan: Plan = {
  departure: "2030-01-10T16:00:00Z",
  departure_timezone: "America/Los_Angeles",
  load_lb: 42_000,
  interval_miles: 25,
  engine: "valhalla",
  notices: [],
  recommendation: { route_id: "A", can_travel: true, reason: "Fewest High miles: 25 against 50." },
  routes: [makeRoute("A"), makeRoute("B"), makeRoute("C")],
};

/** A 2 by 3 grid with one empty corner. Wind rises by 10 mph every hour. */
export const heatmap: Heatmap = {
  departure: plan.departure,
  hours: 48,
  rows: 2,
  columns: 3,
  north: 48,
  west: -122,
  step: 1,
  thresholds: {
    risk: [1, 2, 3, 4],
    wind: [25, 35, 45, 55],
    rain: [0.1, 0.25, 0.5, 1],
    snow: [0.5, 1, 2, 3],
  },
  layers: {
    risk: Array.from({ length: 49 }, () => [null, 0, 0, 4, 4, 4]),
    wind: Array.from({ length: 49 }, (_, hour) => [null, ...Array<number>(5).fill(hour * 10)]),
    rain: Array.from({ length: 49 }, () => [null, 0, 0, 0, 0, 0]),
    snow: Array.from({ length: 49 }, () => [null, 0, 0, 0, 0, 0]),
  },
};
