import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { heatmap } from "../test/fixtures";
import { Legend } from "./Legend";

it("shows where each band starts", () => {
  render(<Legend layer="wind" thresholds={heatmap.thresholds} />);
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "LowUnder 25 mph",
    "Moderate25+ mph",
    "High35+ mph",
    "Severe45+ mph",
    "No Travel55+ mph",
  ]);
});

it("needs no numbers for overall risk", () => {
  render(<Legend layer="risk" thresholds={heatmap.thresholds} />);
  expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(/^Low$/);
});
