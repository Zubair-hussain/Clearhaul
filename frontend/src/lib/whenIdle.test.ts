import { afterEach, expect, it, vi } from "vitest";
import { whenIdle } from "./whenIdle";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("waits for an idle moment", async () => {
  const request = vi.fn((callback: () => void) => callback());
  vi.stubGlobal("requestIdleCallback", request);
  await whenIdle();
  expect(request).toHaveBeenCalledWith(expect.any(Function), { timeout: 1500 });
});

it("uses a short delay where idle callbacks do not exist", async () => {
  vi.useFakeTimers();
  Reflect.deleteProperty(window, "requestIdleCallback");
  const done = vi.fn();
  const waiting = whenIdle().then(done);
  expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(200);
  await waiting;
  expect(done).toHaveBeenCalled();
});
