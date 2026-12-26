import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { createHourStore } from "../lib/hourStore";
import { usePlayback } from "./usePlayback";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
});

const pass = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

it("moves forward while playing and stops on pause", () => {
  const store = createHourStore();
  const { result } = renderHook(() => usePlayback(store, 48));
  act(() => result.current.toggle());
  pass(1000);
  expect(store.get()).toBeGreaterThan(3.5);
  expect(store.get()).toBeLessThan(4.5);
  act(() => result.current.pause());
  const stoppedAt = store.get();
  pass(1000);
  expect(store.get()).toBe(stoppedAt);
});

it("stops at the end and starts over on the next play", () => {
  const store = createHourStore();
  store.set(47.9);
  const { result } = renderHook(() => usePlayback(store, 48));
  act(() => result.current.toggle());
  pass(500);
  expect(store.get()).toBe(48);
  expect(result.current.playing).toBe(false);
  act(() => result.current.toggle());
  expect(store.get()).toBe(0);
  expect(result.current.playing).toBe(true);
});
