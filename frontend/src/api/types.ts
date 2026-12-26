export type RiskLevel = "low" | "moderate" | "high" | "severe" | "no_travel";
export type Interval = 10 | 25 | 50;
export type Layer = "risk" | "wind" | "rain" | "snow";

export interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
  timezone: string;
}

export interface Trip {
  origin: Place;
  destination: Place;
  /** Wall-clock time at the origin, as YYYY-MM-DDTHH:mm. */
  departure: string;
  loadLb: number;
  interval: Interval;
}

export interface Checkpoint {
  mile: number;
  lat: number;
  lon: number;
  eta: string;
  timezone: string;
  level: RiskLevel;
  causes: ("wind" | "rain" | "snow")[];
  raised_by_load: boolean;
  wind_mph: number;
  gust_mph: number;
  rain_in_per_hour: number;
  snow_in_per_hour: number;
}

export interface RouteLine {
  /** [longitude, latitude] pairs. */
  coordinates: [number, number][];
  /** Minutes since departure at each coordinate. */
  minutes: number[];
  /** Index ranges into coordinates, both ends included. */
  segments: { level: RiskLevel; start: number; end: number }[];
}

export interface Route {
  id: string;
  name: string;
  distance_miles: number;
  duration_minutes: number;
  arrival: string;
  arrival_timezone: string;
  worst_level: RiskLevel;
  average_risk: number;
  miles_by_level: Record<RiskLevel, number>;
  line: RouteLine;
  checkpoints: Checkpoint[];
}

export interface Plan {
  departure: string;
  departure_timezone: string;
  load_lb: number;
  interval_miles: Interval;
  engine: string;
  notices: string[];
  recommendation: { route_id: string; can_travel: boolean; reason: string };
  routes: Route[];
}

export interface Heatmap {
  departure: string;
  hours: number;
  rows: number;
  columns: number;
  /** Latitude of the first row and longitude of the first column. */
  north: number;
  west: number;
  step: number;
  thresholds: Record<Layer, number[]>;
  /** For each layer, one list of cells per hour, row by row from the north-west. */
  layers: Record<Layer, (number | null)[][]>;
}
