import { act, render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { createHourStore } from "../lib/hourStore";
import type { MapEvents } from "../lib/tripMap";
import { heatmap, makeCheckpoint, plan } from "../test/fixtures";
import MapView from "./MapView";

const { created } = vi.hoisted(() => ({
  created: [] as { events: MapEvents; calls: Record<string, ReturnType<typeof vi.fn>> }[],
}));

vi.mock("../lib/tripMap", () => ({
  TripMap: class {
    showPlan = vi.fn(() => Promise.resolve());
    showHeatmap = vi.fn(() => Promise.resolve());
    select = vi.fn();
    setLayer = vi.fn();
    setHour = vi.fn();
    showCheckpoint = vi.fn();
    destroy = vi.fn();
    constructor(_container: HTMLElement, events: MapEvents) {
      created.push({ events, calls: this as never });
    }
  },
}));

beforeEach(() => {
  created.length = 0;
});

function show() {
  const store = createHourStore();
  const props = {
    plan: null,
    heatmap: null,
    layer: "risk" as const,
    selectedId: "A",
    checkpoint: null,
    store,
    onSelectRoute: vi.fn(),
    onSelectCheckpoint: vi.fn(),
  };
  const view = render(<MapView {...props} />);
  return { store, props, view, map: created[0]! };
}

it("passes every change on to the map", () => {
  const { store, props, view, map } = show();
  expect(map.calls.showPlan).not.toHaveBeenCalled();
  const checkpoint = makeCheckpoint();
  view.rerender(
    <MapView
      {...props}
      plan={plan}
      heatmap={heatmap}
      layer="wind"
      selectedId="B"
      checkpoint={checkpoint}
    />,
  );
  expect(map.calls.showPlan).toHaveBeenCalledWith(plan, "B");
  expect(map.calls.showHeatmap).toHaveBeenLastCalledWith(heatmap);
  expect(map.calls.setLayer).toHaveBeenLastCalledWith("wind");
  expect(map.calls.select).toHaveBeenLastCalledWith("B");
  expect(map.calls.showCheckpoint).toHaveBeenLastCalledWith(checkpoint);
  act(() => store.set(7));
  expect(map.calls.setHour).toHaveBeenLastCalledWith(7);
});

it("calls the newest handlers without rebuilding the map", () => {
  const { props, view, map } = show();
  const onSelectRoute = vi.fn();
  const onSelectCheckpoint = vi.fn();
  view.rerender(<MapView {...props} {...{ onSelectRoute, onSelectCheckpoint }} />);
  map.events.onSelectRoute("C");
  map.events.onSelectCheckpoint("C", 1);
  expect(onSelectRoute).toHaveBeenCalledWith("C");
  expect(onSelectCheckpoint).toHaveBeenCalledWith("C", 1);
  expect(created).toHaveLength(1);
});

it("destroys the map when it leaves the page", () => {
  const { view, map } = show();
  view.unmount();
  expect(map.calls.destroy).toHaveBeenCalled();
});
