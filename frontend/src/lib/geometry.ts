import type { Route, RouteLine } from "../api/types";

type LonLat = [number, number];

const MAX_CORRIDOR_POINTS = 1400;
const MIN_SPACING_DEGREES = 0.15;

function between(a: LonLat, b: LonLat, share: number): LonLat {
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
}

/** Where the truck is a number of minutes after departure. */
export function positionAt(line: RouteLine, minutes: number): LonLat {
  const { coordinates, minutes: times } = line;
  const right = times.findIndex((time) => time >= minutes);
  const last = coordinates.at(-1) ?? [0, 0];
  if (right < 0) return last;
  const end = coordinates[right] ?? last;
  const start = coordinates[right - 1];
  const from = times[right - 1];
  const to = times[right];
  if (!start || from === undefined || to === undefined || to === from) return end;
  return between(start, end, (minutes - from) / (to - from));
}

const LABEL_SHARES = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];

/** One label position per route, where it is easiest to tell from the other routes. */
export function labelPositions(routes: Route[]): LonLat[] {
  const spots = routes.map((route) =>
    LABEL_SHARES.map((share) => positionAt(route.line, route.duration_minutes * share)),
  );
  const chosen: LonLat[] = [];
  spots.forEach((own, index) => {
    const others = spots.filter((_, other) => other !== index).flat();
    const clearance = (spot: LonLat) =>
      Math.min(...[...others, ...chosen].map((b) => Math.hypot(spot[0] - b[0], spot[1] - b[1])));
    chosen.push(own.reduce((best, spot) => (clearance(spot) > clearance(best) ? spot : best)));
  });
  return chosen;
}

export function boundsOf(routes: Route[]): [LonLat, LonLat] {
  const all = routes.flatMap((route) => route.line.coordinates);
  const west = all.reduce((low, [lon]) => Math.min(low, lon), Infinity);
  const east = all.reduce((high, [lon]) => Math.max(high, lon), -Infinity);
  const south = all.reduce((low, [, lat]) => Math.min(low, lat), Infinity);
  const north = all.reduce((high, [, lat]) => Math.max(high, lat), -Infinity);
  return [
    [west, south],
    [east, north],
  ];
}

/** Evenly spaced points along every route, few enough for one heatmap request. */
export function corridorPoints(routes: Route[]): { lat: number; lon: number }[] {
  const legs = routes.flatMap(({ line }) =>
    line.coordinates.slice(1).map((end, index) => {
      const start = line.coordinates[index] ?? end;
      return { start, end, length: Math.hypot(end[0] - start[0], end[1] - start[1]) };
    }),
  );
  const total = legs.reduce((sum, leg) => sum + leg.length, 0);
  const spacing = Math.max(MIN_SPACING_DEGREES, total / (MAX_CORRIDOR_POINTS - 2 * routes.length));
  const ends = routes.flatMap(({ line }) => [line.coordinates[0], line.coordinates.at(-1)]);
  const points = ends.filter((point) => point !== undefined);
  let untilNext = spacing;
  for (const { start, end, length } of legs) {
    let along = untilNext;
    for (; along <= length; along += spacing) points.push(between(start, end, along / length));
    untilNext = along - length;
  }
  return points.map(([lon, lat]) => ({ lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) }));
}
