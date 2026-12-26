import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { createHourStore } from "../lib/hourStore";
import { heatmap, plan } from "../test/fixtures";
import { ForecastBar } from "./ForecastBar";

function show(props = {}) {
  const handlers = { onRetry: vi.fn(), onLayerChange: vi.fn() };
  render(
    <ForecastBar
      plan={plan}
      heatmap={heatmap}
      error={null}
      layer="wind"
      store={createHourStore()}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

it("switches layers", async () => {
  const { onLayerChange } = show();
  expect(screen.getByRole("list", { name: "Color scale" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("radio", { name: "Snow" }));
  expect(onLayerChange).toHaveBeenCalledWith("snow");
});

it("says that the forecast is loading", () => {
  show({ heatmap: null });
  expect(screen.getByRole("status")).toHaveTextContent("Loading the 48 hour forecast");
  expect(screen.getByRole("slider")).toBeDisabled();
});

it("offers to reload a failed forecast", async () => {
  const { onRetry } = show({ heatmap: null, error: "The forecast service is busy." });
  expect(screen.getByRole("alert")).toHaveTextContent("The forecast service is busy.");
  await userEvent.click(screen.getByRole("button", { name: "Reload forecast" }));
  expect(onRetry).toHaveBeenCalled();
});
