import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeAudio } from "../test/fakeAudio";
import { useNarration } from "./useNarration";

const onEnded = vi.fn();
const onBlocked = vi.fn();

function start(playing = true) {
  return renderHook(
    (props: { source: string; playing: boolean }) =>
      useNarration({ ...props, onEnded, onBlocked }),
    { initialProps: { source: "one.mp3", playing } },
  );
}

beforeEach(() => {
  FakeAudio.install();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("speaks and reports the end", () => {
  start();
  expect(FakeAudio.current.play).toHaveBeenCalledTimes(1);
  FakeAudio.current.finish();
  expect(onEnded).toHaveBeenCalledTimes(1);
});

it("stops the old recording when the step changes", () => {
  const { rerender } = start();
  const first = FakeAudio.current;
  rerender({ source: "two.mp3", playing: true });
  expect(first.pause).toHaveBeenCalled();
  expect(FakeAudio.current.source).toBe("two.mp3");
  first.finish();
  expect(onEnded).not.toHaveBeenCalled();
});

it("pauses and continues the same recording", () => {
  const { rerender } = start();
  rerender({ source: "one.mp3", playing: false });
  expect(FakeAudio.current.pause).toHaveBeenCalled();
  rerender({ source: "one.mp3", playing: true });
  expect(FakeAudio.players).toHaveLength(1);
  expect(FakeAudio.current.play).toHaveBeenCalledTimes(2);
});

it("reports when the browser blocks sound, but not when a step is skipped", async () => {
  FakeAudio.refusal = new DOMException("skipped", "AbortError");
  start();
  await act(() => Promise.resolve());
  expect(onBlocked).not.toHaveBeenCalled();

  FakeAudio.refusal = new DOMException("blocked", "NotAllowedError");
  start();
  await act(() => Promise.resolve());
  expect(onBlocked).toHaveBeenCalledTimes(1);
});
