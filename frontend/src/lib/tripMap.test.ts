import { beforeEach, expect, it, vi } from "vitest";
import { heatmap, makeCheckpoint, plan } from "../test/fixtures";
import { FakeMap, FakeMarker, FakePopup } from "../test/fakeMapLibre";
import { checkpointCard, TripMap } from "./tripMap";

vi.mock("maplibre-gl", async () => (await import("../test/fakeMapLibre")).fakeMapLibre);
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({ default: "worker.js" }));

const events = { onSelectRoute: vi.fn(), onSelectCheckpoint: vi.fn() };
let map: TripMap;
let fake: FakeMap;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const truck = () => FakeMarker.all.find((marker) => marker.getElement().className === "truck-dot")!;
const labels = () =>
  FakeMarker.all.filter((marker) => marker.getElement().dataset.route && !marker.removed);

function dataOf(source: string) {
  const setData = fake.getSource(source)!.setData as ReturnType<typeof vi.fn>;
  return setData.mock.lastCall![0] as {
    features: { properties: Record<string, unknown>; geometry: { coordinates: unknown[] } }[];
  };
}

beforeEach(async () => {
  vi.clearAllMocks();
  FakeMarker.all = [];
  FakePopup.open = [];
  map = new TripMap(document.createElement("div"), events);
  fake = FakeMap.latest;
  await map.showPlan(plan, "A");
});

it("draws every route split by risk, and every checkpoint", () => {
  const lines = dataOf("routes").features;
  expect(lines).toHaveLength(6);
  expect(lines[0]!.properties).toEqual({ route: "A", color: "#30b158" });
  expect(lines[1]!.geometry.coordinates).toHaveLength(2);
  expect(dataOf("checkpoints").features).toHaveLength(9);
});

it("fits all routes, leaving room for the panels on wide screens", async () => {
  const screen = vi.spyOn(window, "matchMedia");
  screen.mockReturnValue({ matches: false } as MediaQueryList);
  await map.showPlan(plan, "A");
  expect(fake.fitBounds.mock.lastCall![1]).toMatchObject({ padding: { left: 40 }, duration: 900 });
  screen.mockReturnValue({ matches: true } as MediaQueryList);
  await map.showPlan(plan, "A");
  expect(fake.fitBounds.mock.lastCall![1]).toMatchObject({ padding: { left: 460 }, duration: 0 });
});

it("labels each route and highlights the selected one", () => {
  expect(labels().map((label) => label.getElement().textContent)).toEqual([
    "A2 h 0 min",
    "B2 h 0 min",
    "C2 h 0 min",
  ]);
  map.select("B");
  expect(labels().map((label) => label.getElement().dataset.selected)).toEqual([
    "false",
    "true",
    "false",
  ]);
});

it("replaces old labels when a new plan arrives", async () => {
  await map.showPlan(plan, "A");
  expect(labels()).toHaveLength(3);
});

it("reports clicks on labels, lines and checkpoints", () => {
  labels()[1]!.getElement().click();
  expect(events.onSelectRoute).toHaveBeenLastCalledWith("B");

  const lineClick = fake.handlers.get("click routes-line")!;
  lineClick({ features: [{ properties: { route: "C" } }] });
  expect(events.onSelectRoute).toHaveBeenLastCalledWith("C");

  const preventDefault = vi.fn();
  const pointClick = fake.handlers.get("click checkpoints")!;
  pointClick({ features: [{ properties: { route: "A", index: 2 } }], preventDefault });
  expect(events.onSelectCheckpoint).toHaveBeenCalledWith("A", 2);
  expect(preventDefault).toHaveBeenCalled();
});

it("ignores a line click already handled by a checkpoint, and empty clicks", () => {
  fake.handlers.get("click routes-line")!({
    defaultPrevented: true,
    features: [{ properties: { route: "C" } }],
  });
  fake.handlers.get("click checkpoints")!({ features: [] });
  expect(events.onSelectRoute).not.toHaveBeenCalled();
  expect(events.onSelectCheckpoint).not.toHaveBeenCalled();
});

it("shows a pointer over things that can be clicked", () => {
  fake.handlers.get("mouseenter routes-line")!({});
  expect(fake.canvas.style.cursor).toBe("pointer");
  fake.handlers.get("mouseleave routes-line")!({});
  expect(fake.canvas.style.cursor).toBe("");
});

it("opens one popup at a time and moves the map only when needed", () => {
  map.showCheckpoint(makeCheckpoint());
  expect(fake.easeTo).not.toHaveBeenCalled();
  fake.inView = false;
  map.showCheckpoint(makeCheckpoint({ mile: 50 }));
  expect(FakePopup.open).toHaveLength(1);
  expect(FakePopup.open[0]!.content).toHaveTextContent("Mile 50");
  expect(fake.easeTo).toHaveBeenCalledWith({ center: [-122, 47] });
  map.showCheckpoint(null);
  expect(FakePopup.open).toHaveLength(0);
});

it("describes a checkpoint in full", () => {
  const card = checkpointCard(
    makeCheckpoint({ level: "severe", causes: ["wind"], wind_mph: 40, raised_by_load: true }),
  );
  expect(card).toHaveTextContent("Severe");
  expect(card).toHaveTextContent("Wind 40 mph, raised by load");
  expect(card).toHaveTextContent("ETA Thu 8:00 AM PST");
  expect(card).toHaveTextContent("Wind 40 mph, gusts 15. Rain 0.00, snow 0.0 in/hr.");
});

it("adds the heatmap under the routes, replaces it and removes it", async () => {
  await map.showHeatmap(heatmap);
  expect(fake.getSource("heat")).toMatchObject({ type: "canvas", animate: false });
  await map.showHeatmap(heatmap);
  expect(fake.layers.has("heat")).toBe(true);
  await map.showHeatmap(null);
  expect(fake.layers.has("heat")).toBe(false);
  expect(fake.getSource("heat")).toBeUndefined();
});

it("redraws once per frame however often the slider moves", async () => {
  await map.showHeatmap(heatmap);
  const source = fake.getSource("heat")!;
  map.setHour(0.25);
  map.setHour(0.5);
  map.setLayer("wind");
  await nextFrame();
  expect(source.play).toHaveBeenCalledTimes(1);
  expect(source.pause).toHaveBeenCalledTimes(1);
});

it("moves the truck even before the heatmap has loaded", async () => {
  map.setHour(1);
  await nextFrame();
  expect(truck().position).toEqual([-121, 47]);
});

it("does nothing when a route is selected before a plan exists", () => {
  const empty = new TripMap(document.createElement("div"), events);
  empty.select("B");
  expect(FakeMap.latest.setPaintProperty).not.toHaveBeenCalled();
});

it("falls back to a plain background once if the map style cannot load", () => {
  const fail = fake.handlers.get("error")!;
  fail({});
  fail({});
  expect(fake.setStyle).toHaveBeenCalledTimes(1);
});

it("ignores single tile errors", () => {
  fake.styleLoaded = true;
  fake.handlers.get("error")!({});
  expect(fake.setStyle).not.toHaveBeenCalled();
});

it("cleans up", () => {
  map.destroy();
  expect(fake.remove).toHaveBeenCalled();
});
