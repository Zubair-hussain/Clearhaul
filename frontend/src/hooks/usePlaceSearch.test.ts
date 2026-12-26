import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { searchPlaces } from "../api/client";
import { seattle } from "../test/fixtures";
import { usePlaceSearch } from "./usePlaceSearch";

vi.mock("../api/client", () => ({ searchPlaces: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(searchPlaces).mockReset().mockResolvedValue([seattle]);
});

const settle = () => act(() => vi.advanceTimersByTimeAsync(300));

it("waits for typing to pause", async () => {
  const { result, rerender } = renderHook(({ text }) => usePlaceSearch(text, true), {
    initialProps: { text: "se" },
  });
  rerender({ text: "sea" });
  rerender({ text: "seat" });
  await settle();
  expect(searchPlaces).toHaveBeenCalledTimes(1);
  expect(result.current).toEqual({ places: [seattle], settled: true, failed: false });
});

it("does not search for one letter or while closed", async () => {
  renderHook(() => usePlaceSearch("s", true));
  renderHook(() => usePlaceSearch("seattle", false));
  await settle();
  expect(searchPlaces).not.toHaveBeenCalled();
});

it("reports a failed search", async () => {
  vi.mocked(searchPlaces).mockRejectedValue(new Error("down"));
  const { result } = renderHook(() => usePlaceSearch("seattle", true));
  await settle();
  expect(result.current.failed).toBe(true);
});

it("ignores a cancelled search", async () => {
  vi.mocked(searchPlaces).mockImplementation(
    (_query, signal) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(new Error("aborted"))),
      ),
  );
  const { result, unmount } = renderHook(() => usePlaceSearch("seattle", true));
  await settle();
  unmount();
  await settle();
  expect(result.current.failed).toBe(false);
});
