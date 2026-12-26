import { expect, it } from "vitest";
import { makeCheckpoint } from "../test/fixtures";
import { describeCause, riskStretches } from "./risk";

it("describes calm weather by its wind", () => {
  expect(describeCause(makeCheckpoint())).toBe("Wind 8 mph");
});

it("lists every cause", () => {
  const checkpoint = makeCheckpoint({
    causes: ["rain", "snow"],
    rain_in_per_hour: 0.3,
    snow_in_per_hour: 1.25,
  });
  expect(describeCause(checkpoint)).toBe("Rain 0.30 in/hr, Snow 1.3 in/hr");
});

it("says when the load raised the level", () => {
  const checkpoint = makeCheckpoint({ causes: ["wind"], wind_mph: 47, raised_by_load: true });
  expect(describeCause(checkpoint)).toBe("Wind 47 mph, raised by load");
});

it("merges neighbouring stretches at the same level", () => {
  const checkpoints = [
    makeCheckpoint({ mile: 0 }),
    makeCheckpoint({ mile: 25 }),
    makeCheckpoint({ mile: 50, level: "high" }),
    makeCheckpoint({ mile: 60 }),
  ];
  expect(riskStretches(checkpoints)).toEqual([
    { level: "low", miles: 37.5 },
    { level: "high", miles: 17.5 },
    { level: "low", miles: 5 },
  ]);
});
