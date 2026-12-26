import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { Plan } from "../api/types";
import { plan } from "../test/fixtures";
import { Results } from "./Results";

function show(change: Partial<Plan> = {}, selectedId = "B") {
  const handlers = { onSelectRoute: vi.fn(), onSelectCheckpoint: vi.fn() };
  render(
    <Results plan={{ ...plan, ...change }} selectedId={selectedId} focused={null} {...handlers} />,
  );
  return handlers;
}

it("recommends a route and gives the reason once", () => {
  show();
  expect(screen.getByRole("heading", { name: "Take route A" })).toBeInTheDocument();
  expect(screen.getAllByText(plan.recommendation.reason)).toHaveLength(1);
});

it("warns against leaving when every route is blocked", () => {
  show({ recommendation: { ...plan.recommendation, can_travel: false } });
  expect(screen.getByRole("heading", { name: "Do not depart at this time" })).toBeInTheDocument();
  expect(screen.getByText(/Every route meets No Travel/)).toBeInTheDocument();
});

it("shows notices", () => {
  show({ notices: ["General road data."] });
  expect(screen.getByText("General road data.")).toBeInTheDocument();
});

it("lists checkpoints of the selected route and passes on choices", async () => {
  const { onSelectRoute, onSelectCheckpoint } = show();
  expect(screen.getByRole("heading", { name: "Checkpoints on route B" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /^CI-67/ }));
  expect(onSelectRoute).toHaveBeenCalledWith("C");
  await userEvent.click(screen.getByRole("button", { name: /Mile 50/ }));
  expect(onSelectCheckpoint).toHaveBeenCalledWith("B", 1);
});
