import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { TOUR_STEPS } from "./steps";
import { TourArt } from "./TourArt";

it.each(TOUR_STEPS.map((step) => step.id))("draws a picture for %s", (id) => {
  const { container } = render(<TourArt id={id} />);
  const art = container.querySelector("svg");
  expect(art).toHaveAttribute("aria-hidden", "true");
  expect(art?.childElementCount).toBeGreaterThan(0);
});

it("names every risk level", () => {
  const { container } = render(<TourArt id="map" />);
  expect(container).toHaveTextContent("LowModerateHighSevereNo Travel");
});
