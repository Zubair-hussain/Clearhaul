import { expect, it } from "vitest";
import type { RouteLine } from "../api/types";
import { makeRoute, plan } from "../test/fixtures";
import { boundsOf, corridorPoints, labelPositions, positionAt } from "./geometry";

const { line } = makeRoute("A");

it("places the truck between two points", () => {
  expect(positionAt(line, 30)).toEqual([-121.5, 47]);
  expect(positionAt(line, 90)).toEqual([-120.5, 47.5]);
});

it("keeps the truck on the route before and after the trip", () => {
  expect(positionAt(line, 0)).toEqual([-122, 47]);
  expect(positionAt(line, 9999)).toEqual([-120, 48]);
});

it("handles repeated times and an empty line", () => {
  const paused: RouteLine = { ...line, minutes: [0, 0, 0] };
  expect(positionAt(paused, 0)).toEqual([-122, 47]);
  expect(positionAt({ coordinates: [], minutes: [], segments: [] }, 5)).toEqual([0, 0]);
});

it("puts labels where the routes are apart", () => {
  const north = makeRoute("A");
  const south = makeRoute("B", {
    line: {
      ...line,
      coordinates: [
        [-122, 47],
        [-121, 45],
        [-120, 48],
      ],
    },
  });
  const [first, second] = labelPositions([north, south]);
  expect(first?.[1]).toBeGreaterThanOrEqual(47);
  expect(second).toEqual([-121, 45]);
});

it("finds the bounds of all routes", () => {
  expect(boundsOf(plan.routes)).toEqual([
    [-122, 47],
    [-120, 48],
  ]);
});

it("samples the corridor evenly, ends included", () => {
  const points = corridorPoints([makeRoute("A")]);
  expect(points).toContainEqual({ lat: 47, lon: -122 });
  expect(points).toContainEqual({ lat: 48, lon: -120 });
  expect(points.length).toBe(2 + Math.floor((1 + Math.SQRT2) / 0.15));
});

it("stays inside the request limit on very long trips", () => {
  const far = makeRoute("A", {
    line: {
      coordinates: Array.from({ length: 4000 }, (_, i) => [-120 + (i % 2) * 40, 30 + i / 200]),
      minutes: [],
      segments: [],
    },
  });
  expect(corridorPoints([far, far, far]).length).toBeLessThanOrEqual(1500);
});
