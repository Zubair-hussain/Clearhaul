import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { ApiError, requestHeatmap, requestPlan } from "./api/client";
import type { Checkpoint } from "./api/types";
import { FakeAudio } from "./test/fakeAudio";
import { heatmap, plan } from "./test/fixtures";

vi.mock("./api/client", async (original) => ({
  ...(await original<typeof import("./api/client")>()),
  wakeServer: vi.fn(),
  requestPlan: vi.fn(),
  requestHeatmap: vi.fn(),
}));

vi.mock("./components/MapView", () => ({
  default: (props: {
    selectedId: string;
    checkpoint: Checkpoint | null;
    onSelectRoute: (id: string) => void;
  }) => (
    <div data-testid="map">
      {props.selectedId} {props.checkpoint?.mile}
      <button onClick={() => props.onSelectRoute("C")}>Pick C on map</button>
    </div>
  ),
}));

beforeEach(() => {
  vi.mocked(requestPlan).mockResolvedValue(plan);
  vi.mocked(requestHeatmap).mockResolvedValue(heatmap);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const planSample = () =>
  userEvent.click(screen.getByRole("button", { name: "Try Seattle to Spokane" }));

it("plans a trip and keeps the map and the list in step", async () => {
  render(<App />);
  await planSample();
  expect(await screen.findByRole("heading", { name: "Take route A" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Mile 50/ }));
  expect(await screen.findByTestId("map")).toHaveTextContent("A 50");
  await userEvent.click(screen.getByRole("button", { name: "Pick C on map" }));
  expect(screen.getByRole("heading", { name: "Checkpoints on route C" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Weather forecast" })).toBeInTheDocument();
});

it("says what is happening while it works", async () => {
  vi.mocked(requestPlan).mockReturnValue(new Promise(() => undefined));
  render(<App />);
  await planSample();
  expect(screen.getByText(/Comparing three routes/)).toBeInTheDocument();
});

it("shows a readable error", async () => {
  vi.mocked(requestPlan).mockRejectedValue(new ApiError("No truck route connects these places."));
  render(<App />);
  await planSample();
  expect(await screen.findByRole("alert")).toHaveTextContent("No truck route connects");
});

it("opens the guide with an example trip and returns to the page", async () => {
  FakeAudio.install();
  render(<App />);
  const guide = screen.getByRole("button", { name: "Guide" });
  await userEvent.click(guide);
  expect(screen.getByRole("dialog", { name: "Welcome to Clearhaul" })).toBeInTheDocument();
  expect(await screen.findByText("Take route A")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "To", hidden: true })).toHaveValue("Spokane, Washington");
  await userEvent.click(screen.getByRole("button", { name: "Close guide" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(guide).toHaveFocus();

  vi.mocked(requestPlan).mockClear();
  await userEvent.click(guide);
  expect(requestPlan).not.toHaveBeenCalled();
});
