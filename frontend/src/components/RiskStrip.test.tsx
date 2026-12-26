import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { makeRoute } from "../test/fixtures";
import { RiskStrip } from "./RiskStrip";

it("draws one block per stretch and describes it in words", () => {
  render(<RiskStrip route={makeRoute("A")} />);
  const strip = screen.getByRole("img", {
    name: "Risk along the route: 75 miles Low, 25 miles High",
  });
  expect(strip.children).toHaveLength(2);
  expect(strip.children[0]).toHaveStyle({ flexGrow: 75 });
});
