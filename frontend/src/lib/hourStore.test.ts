import { expect, it, vi } from "vitest";
import { createHourStore } from "./hourStore";

it("tells listeners about changes only", () => {
  const store = createHourStore();
  const listener = vi.fn();
  const stop = store.subscribe(listener);
  store.set(5);
  store.set(5);
  expect(store.get()).toBe(5);
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  store.set(6);
  expect(listener).toHaveBeenCalledTimes(1);
});
