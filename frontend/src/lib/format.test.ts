import { expect, it } from "vitest";
import { addHours, formatDuration, formatMiles, formatTime, formatZone, nextHour } from "./format";

it("formats durations and carries rounded minutes into hours", () => {
  expect(formatDuration(45)).toBe("45 min");
  expect(formatDuration(125)).toBe("2 h 5 min");
  expect(formatDuration(119.7)).toBe("2 h 0 min");
});

it("formats miles", () => {
  expect(formatMiles(1016.8)).toBe("1,017 mi");
});

it("shows time on the local clock", () => {
  expect(formatTime("2030-01-10T16:00:00Z", "America/Chicago")).toBe("Thu 10:00 AM CST");
  expect(formatTime("2030-01-10T16:00:00Z", "America/Denver")).toBe("Thu 9:00 AM MST");
});

it("names time zones", () => {
  expect(formatZone("America/Los_Angeles")).toBe("Pacific Time");
});

it("adds fractions of an hour", () => {
  expect(addHours("2030-01-10T16:00:00Z", 1.5)).toBe("2030-01-10T17:30:00.000Z");
});

it("finds the next full hour in another zone, even across midnight", () => {
  const now = new Date("2030-01-10T05:20:00Z");
  expect(nextHour("America/Chicago", now)).toBe("2030-01-10T00:00");
  expect(nextHour("America/Los_Angeles", now)).toBe("2030-01-09T22:00");
});

it("moves on when the hour has just started", () => {
  expect(nextHour("UTC", new Date("2030-01-10T05:00:00Z"))).toBe("2030-01-10T06:00");
});
