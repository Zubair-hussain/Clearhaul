import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { createHourStore } from "../lib/hourStore";
import { plan } from "../test/fixtures";
import { ForecastSlider, ForecastTime } from "./ForecastSlider";

function show(disabled = false) {
  const store = createHourStore();
  render(
    <>
      <ForecastTime plan={plan} store={store} />
      <ForecastSlider plan={plan} store={store} lastHour={48} disabled={disabled} />
    </>,
  );
  return store;
}

const slider = () => screen.getByRole("slider", { name: "Hours after departure" });

it("shows the forecast time at the origin", () => {
  const store = show();
  expect(screen.getByText("Thu 8:00 AM PST")).toBeInTheDocument();
  expect(screen.getByText("At departure")).toBeInTheDocument();
  act(() => store.set(2.5));
  expect(screen.getByText("Thu 10:30 AM PST")).toBeInTheDocument();
  expect(slider()).toHaveAttribute(
    "aria-valuetext",
    "2 h 30 min after departure, Thu 10:30 AM PST",
  );
});

it("moves when dragged", () => {
  const store = show();
  fireEvent.change(slider(), { target: { value: "12.3" } });
  expect(store.get()).toBe(12.3);
});

it("steps by whole hours with the arrow keys and stays in range", () => {
  const store = show();
  fireEvent.keyDown(slider(), { key: "ArrowLeft" });
  expect(store.get()).toBe(0);
  fireEvent.keyDown(slider(), { key: "ArrowRight" });
  fireEvent.keyDown(slider(), { key: "ArrowUp" });
  expect(store.get()).toBe(2);
  fireEvent.keyDown(slider(), { key: "a" });
  expect(store.get()).toBe(2);
});

it("plays, and stops when the slider is taken over", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "Play forecast" }));
  expect(screen.getByRole("button", { name: "Pause forecast" })).toBeInTheDocument();
  fireEvent.change(slider(), { target: { value: "10" } });
  expect(screen.getByRole("button", { name: "Play forecast" })).toBeInTheDocument();
});

it("waits for the forecast", () => {
  show(true);
  expect(slider()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Play forecast" })).toBeDisabled();
});
