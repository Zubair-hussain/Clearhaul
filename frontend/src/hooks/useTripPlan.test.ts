import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError, requestHeatmap, requestPlan } from "../api/client";
import { heatmap, plan, trip } from "../test/fixtures";
import { useTripPlan } from "./useTripPlan";

vi.mock("../api/client", async (original) => ({
  ...(await original<typeof import("../api/client")>()),
  requestPlan: vi.fn(),
  requestHeatmap: vi.fn(),
}));

/** Run something and let the promises it settles finish. */
const flush = (action: () => void) =>
  act(async () => {
    action();
    await Promise.resolve();
  });

beforeEach(() => {
  vi.mocked(requestPlan).mockReset().mockResolvedValue(plan);
  vi.mocked(requestHeatmap).mockReset().mockResolvedValue(heatmap);
});

it("shows the plan before the heatmap arrives", async () => {
  let deliver: (value: typeof heatmap) => void = () => undefined;
  vi.mocked(requestHeatmap).mockReturnValue(new Promise((resolve) => (deliver = resolve)));
  const { result } = renderHook(() => useTripPlan());
  act(() => void result.current.submit(trip));
  expect(result.current.status).toBe("loading");
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(result.current.plan).toBe(plan);
  expect(result.current.heatmap).toBeNull();
  await flush(() => deliver(heatmap));
  expect(result.current.heatmap).toBe(heatmap);
});

it("reports a failed plan", async () => {
  vi.mocked(requestPlan).mockRejectedValue(new ApiError("No road", { origin: "Bad" }));
  const { result } = renderHook(() => useTripPlan());
  await act(() => result.current.submit(trip));
  expect(result.current.status).toBe("failed");
  expect(result.current.error?.fields).toEqual({ origin: "Bad" });
});

it("hides technical details of unexpected errors", async () => {
  vi.mocked(requestPlan).mockRejectedValue(new Error("undefined is not a function"));
  const { result } = renderHook(() => useTripPlan());
  await act(() => result.current.submit(trip));
  expect(result.current.error?.message).toBe("Something went wrong. Try again shortly.");
});

it("keeps the routes when only the heatmap fails, and can retry it", async () => {
  vi.mocked(requestHeatmap).mockRejectedValueOnce(new ApiError("Busy"));
  const { result } = renderHook(() => useTripPlan());
  await act(() => result.current.submit(trip));
  expect(result.current.plan).toBe(plan);
  expect(result.current.heatmapError).toBe("Busy");
  await flush(() => result.current.retryHeatmap());
  expect(result.current.heatmap).toBe(heatmap);
  expect(result.current.heatmapError).toBeNull();
});

it("has nothing to retry without a plan", () => {
  const { result } = renderHook(() => useTripPlan());
  act(() => result.current.retryHeatmap());
  expect(requestHeatmap).not.toHaveBeenCalled();
});

it("ignores the answer to a trip that was replaced", async () => {
  const answers: ((value: typeof plan) => void)[] = [];
  vi.mocked(requestPlan).mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  const { result } = renderHook(() => useTripPlan());
  act(() => void result.current.submit(trip));
  act(() => void result.current.submit(trip));
  const second = { ...plan, engine: "second" };
  await flush(() => {
    answers[1]!(second);
    answers[0]!(plan);
  });
  expect(result.current.plan).toBe(second);
});

it("ignores failures of cancelled requests", async () => {
  const failures: ((reason: Error) => void)[] = [];
  vi.mocked(requestPlan).mockImplementation(
    () => new Promise((_resolve, reject) => failures.push(reject)),
  );
  const { result, unmount } = renderHook(() => useTripPlan());
  act(() => void result.current.submit(trip));
  unmount();
  await flush(() => failures[0]!(new Error("cancelled")));
  expect(result.current.error).toBeNull();
});

it("ignores a heatmap failure after the page has moved on", async () => {
  let fail: (reason: Error) => void = () => undefined;
  vi.mocked(requestHeatmap).mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));
  const { result, unmount } = renderHook(() => useTripPlan());
  act(() => void result.current.submit(trip));
  await waitFor(() => expect(requestHeatmap).toHaveBeenCalled());
  unmount();
  await flush(() => fail(new Error("cancelled")));
  expect(result.current.heatmapError).toBeNull();
});
