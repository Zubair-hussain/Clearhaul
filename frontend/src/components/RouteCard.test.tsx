import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { makeRoute } from "../test/fixtures";
import { RouteCard } from "./RouteCard";

it("summarizes the route and can be selected", async () => {
  const onSelect = vi.fn();
  render(
    <RouteCard route={makeRoute("A")} recommendation="Fastest" selected={false} onSelect={onSelect} />,
  );
  const button = screen.getByRole("button", { pressed: false });
  expect(button).toHaveTextContent("2 h 0 min");
  expect(button).toHaveTextContent("100 mi, arrives Thu 10:00 AM PST");
  expect(screen.getByText("25 mi High")).toBeInTheDocument();
  expect(screen.getByText("Fastest")).toBeInTheDocument();
  await userEvent.click(button);
  expect(onSelect).toHaveBeenCalled();
});

it("says so when the whole route is low risk", () => {
  const calm = { low: 100, moderate: 0, high: 0, severe: 0, no_travel: 0 };
  render(
    <RouteCard
      route={makeRoute("B", { miles_by_level: calm })}
      recommendation={null}
      selected
      onSelect={vi.fn()}
    />,
  );
  expect(screen.getByText("Low risk all the way")).toBeInTheDocument();
});
