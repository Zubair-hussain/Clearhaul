import { expect, it } from "vitest";
import { TOUR_STEPS } from "./steps";

it("has a recording for every step", () => {
  for (const step of TOUR_STEPS) expect(step.audio, step.id).toContain(`${step.id}.mp3`);
});

it("opens and closes in the middle of the page", () => {
  expect(TOUR_STEPS[0]).toMatchObject({ id: "welcome", target: null });
  expect(TOUR_STEPS.at(-1)).toMatchObject({ id: "done", target: null });
});

it("uses valid selectors", () => {
  for (const { target } of TOUR_STEPS) {
    if (target) expect(() => document.querySelector(target)).not.toThrow();
  }
});
