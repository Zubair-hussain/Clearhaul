import type { Checkpoint, Layer, RiskLevel } from "../api/types";

export const RISK_LEVELS: RiskLevel[] = ["low", "moderate", "high", "severe", "no_travel"];

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: "Low",
  moderate: "Moderate",
  high: "High",
  severe: "Severe",
  no_travel: "No Travel",
};

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: "#30b158",
  moderate: "#f5c400",
  high: "#ff8a00",
  severe: "#e5302a",
  no_travel: "#7a1f6b",
};

export const LAYER_LABELS: Record<Layer, string> = {
  risk: "Risk",
  wind: "Wind",
  rain: "Rain",
  snow: "Snow",
};

export const LAYER_UNITS: Record<Layer, string> = {
  risk: "",
  wind: "mph",
  rain: "in/hr",
  snow: "in/hr",
};

export interface RiskStretch {
  level: RiskLevel;
  miles: number;
}

/**
 * Lengths of road at one level, with neighbours at the same level merged.
 * A checkpoint speaks for the road halfway to the checkpoints beside it.
 */
export function riskStretches(checkpoints: Checkpoint[]): RiskStretch[] {
  const stretches: RiskStretch[] = [];
  checkpoints.forEach((checkpoint, index) => {
    const before = checkpoints[index - 1]?.mile ?? checkpoint.mile;
    const after = checkpoints[index + 1]?.mile ?? checkpoint.mile;
    const miles = (after - before) / 2;
    const last = stretches.at(-1);
    if (last?.level === checkpoint.level) last.miles += miles;
    else stretches.push({ level: checkpoint.level, miles });
  });
  return stretches;
}

/** Short text for what a checkpoint's weather means, such as "Wind 47 mph, raised by load". */
export function describeCause(checkpoint: Checkpoint): string {
  const readings = {
    wind: `Wind ${Math.round(checkpoint.wind_mph)} mph`,
    rain: `Rain ${checkpoint.rain_in_per_hour.toFixed(2)} in/hr`,
    snow: `Snow ${checkpoint.snow_in_per_hour.toFixed(1)} in/hr`,
  };
  if (checkpoint.causes.length === 0) return readings.wind;
  const text = checkpoint.causes.map((cause) => readings[cause]).join(", ");
  return checkpoint.raised_by_load ? `${text}, raised by load` : text;
}
