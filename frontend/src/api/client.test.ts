import { afterEach, expect, it, vi } from "vitest";
import { trip } from "../test/fixtures";
import { ApiError, requestHeatmap, requestPlan, searchPlaces, wakeServer } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
});

const signal = new AbortController().signal;

function respond(body: unknown, status = 200) {
  const mock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
  vi.stubGlobal("fetch", mock);
  return mock as unknown as ReturnType<typeof vi.fn<typeof fetch>>;
}

const sentBody = (mock: ReturnType<typeof respond>) =>
  JSON.parse(mock.mock.calls[0]![1]!.body as string) as unknown;

it("sends a trip without place names", async () => {
  const mock = respond({ routes: [] });
  await requestPlan(trip, signal);
  expect(mock.mock.calls[0]![0]).toBe("/api/plans");
  expect(sentBody(mock)).toEqual({
    origin: { lat: 47.6, lon: -122.33 },
    destination: { lat: 47.66, lon: -117.42 },
    departure: "2030-01-10T08:00",
    load_lb: 42_000,
    interval_miles: 25,
  });
});

it("sends corridor points for the heatmap", async () => {
  const mock = respond({});
  await requestHeatmap([{ lat: 1, lon: 2 }], "2030-01-10T16:00:00Z", 100, signal);
  expect(sentBody(mock)).toEqual({
    points: [{ lat: 1, lon: 2 }],
    departure: "2030-01-10T16:00:00Z",
    load_lb: 100,
  });
});

it("escapes search text", async () => {
  const mock = respond({ places: [] });
  expect(await searchPlaces("a&b c", signal)).toEqual([]);
  expect(mock.mock.calls[0]![0]).toBe("/api/places?q=a%26b+c");
});

it("passes on the server's message and fields", async () => {
  respond({ message: "Check the highlighted fields.", fields: { load_lb: "Too heavy" } }, 400);
  await expect(requestPlan(trip, signal)).rejects.toMatchObject({
    message: "Check the highlighted fields.",
    fields: { load_lb: "Too heavy" },
  });
});

it("copes with an error page that is not JSON", async () => {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("<html>", { status: 502 })));
  await expect(requestPlan(trip, signal)).rejects.toThrow("Something went wrong on the server");
});

it("explains a lost connection", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("failed")));
  await expect(requestPlan(trip, signal)).rejects.toBeInstanceOf(ApiError);
});

it("lets cancellation through unchanged", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new DOMException("stop", "AbortError")));
  await expect(requestPlan(trip, signal)).rejects.toHaveProperty("name", "AbortError");
});

it("ignores a failed wake-up call", () => {
  const mock = vi.fn(() => Promise.reject(new TypeError("failed")));
  vi.stubGlobal("fetch", mock);
  wakeServer();
  expect(mock).toHaveBeenCalledWith("/api/health");
});
