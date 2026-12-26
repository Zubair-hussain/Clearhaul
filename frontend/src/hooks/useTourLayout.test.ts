import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTourLayout } from "./useTourLayout";

const scrollIntoView = vi.fn();
let matching = "";

function addTarget(box: Partial<DOMRect>) {
  const element = document.createElement("div");
  element.className = "target";
  element.getBoundingClientRect = () => box as DOMRect;
  element.scrollIntoView = scrollIntoView;
  document.body.append(element);
  return element;
}

const frames = () =>
  act(() => {
    vi.advanceTimersByTime(50);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes(matching || "none") }));
  matching = "";
  scrollIntoView.mockClear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const card = { current: document.createElement("div") };

it("waits for the target, scrolls to it once and follows it", () => {
  const { result } = renderHook(() => useTourLayout(".target", card));
  frames();
  expect(result.current).toMatchObject({ target: null, arrow: null });

  const box = { left: 10, top: 20, width: 100, height: 40 };
  addTarget(box);
  frames();
  expect(result.current?.target).toEqual(box);
  expect(result.current?.arrow).not.toBeNull();

  box.top = 90;
  frames();
  expect(result.current?.target?.top).toBe(90);
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: "center", behavior: "smooth" });
});

it("ignores a hidden target and respects reduced motion", () => {
  matching = "reduced-motion";
  addTarget({ left: 0, top: 0, width: 0, height: 0 });
  const { result } = renderHook(() => useTourLayout(".target", { current: null }));
  frames();
  expect(result.current?.target).toBeNull();
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
});

it("leaves room for the card on a phone", () => {
  matching = "max-width";
  addTarget({ left: 10, top: 20, width: 100, height: 40 });
  renderHook(() => useTourLayout(".target", card));
  frames();
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
});

it("needs no target", () => {
  const { result } = renderHook(() => useTourLayout(null, card));
  frames();
  expect(result.current?.target).toBeNull();
});
