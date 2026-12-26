import { expect, it } from "vitest";
import { layoutTour } from "./tourLayout";

const card = { width: 360, height: 400 };
const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

it("centers a step that points at nothing", () => {
  expect(layoutTour(null, card, desktop)).toEqual({ card: { left: 540, top: 250 }, arrow: null });
});

it("puts the card on the right and points back at the target", () => {
  const target = { left: 36, top: 100, width: 350, height: 200 };
  const { card: spot, arrow } = layoutTour(target, card, desktop);
  expect(spot.left).toBe(454);
  expect(arrow?.tip).toEqual({ x: 400, y: 200 });
  expect(Math.abs(arrow!.angle)).toBeGreaterThan(90);
});

it("uses the left side when the right is full", () => {
  const { card: spot, arrow } = layoutTour(
    { left: 1100, top: 400, width: 200, height: 40 },
    card,
    desktop,
  );
  expect(spot.left + card.width).toBe(1032);
  expect(arrow?.tip.x).toBe(1086);
});

it("goes above a wide target at the bottom", () => {
  const { card: spot, arrow } = layoutTour(
    { left: 400, top: 730, width: 1000, height: 150 },
    card,
    desktop,
  );
  expect(spot.top + card.height).toBe(662);
  expect(arrow?.tip.y).toBe(716);
});

it("goes below a target at the top of a phone", () => {
  const { card: spot, arrow } = layoutTour(
    { left: 16, top: 40, width: 358, height: 200 },
    card,
    phone,
  );
  expect(spot.top).toBe(308);
  expect(arrow?.tip.y).toBe(254);
});

it("keeps the card on screen when no side has room", () => {
  const upper = layoutTour({ left: 16, top: 200, width: 358, height: 180 }, card, phone);
  expect(upper.card.top).toBe(432);
  expect(upper.arrow?.tip.y).toBe(394);

  const lower = layoutTour({ left: 16, top: 440, width: 358, height: 180 }, card, phone);
  expect(lower.card.top).toBe(12);
  expect(lower.arrow).toBeNull();
});

it("leaves out an arrow that would run backwards", () => {
  const tall = layoutTour({ left: 16, top: 100, width: 358, height: 500 }, card, phone);
  expect(tall.arrow).toBeNull();
});
