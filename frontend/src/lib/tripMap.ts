import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type CanvasSource,
  type ExpressionSpecification,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { Checkpoint, Heatmap, Layer, Plan, Route } from "../api/types";
import { formatDuration, formatTime } from "./format";
import { boundsOf, corridorPoints, labelPositions, positionAt } from "./geometry";
import { HeatRaster } from "./heatRaster";
import { describeCause, RISK_COLORS, RISK_LABELS } from "./risk";

setWorkerUrl(workerUrl);

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
/** Used when the background map cannot load, so routes and weather still show. */
const PLAIN_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#e9ebee" } }],
};
const HEAT = "heat";
const LINES = "routes";
const POINTS = "checkpoints";
const WIDE_SCREEN = "(min-width: 900px)";

export interface MapEvents {
  onSelectRoute: (id: string) => void;
  onSelectCheckpoint: (routeId: string, index: number) => void;
}

const isSelected = (id: string): ExpressionSpecification => ["==", ["get", "route"], id];

function lineFeatures(routes: Route[]) {
  return routes.flatMap((route) =>
    route.line.segments.map((segment) => ({
      type: "Feature" as const,
      properties: { route: route.id, color: RISK_COLORS[segment.level] },
      geometry: {
        type: "LineString" as const,
        coordinates: route.line.coordinates.slice(segment.start, segment.end + 1),
      },
    })),
  );
}

function pointFeatures(routes: Route[]) {
  return routes.flatMap((route) =>
    route.checkpoints.map((checkpoint, index) => ({
      type: "Feature" as const,
      properties: { route: route.id, index, color: RISK_COLORS[checkpoint.level] },
      geometry: { type: "Point" as const, coordinates: [checkpoint.lon, checkpoint.lat] },
    })),
  );
}

function element(tag: string, className: string, text = ""): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function checkpointCard(checkpoint: Checkpoint): HTMLElement {
  const card = element("div", "map-card");
  const title = element("strong", "", RISK_LABELS[checkpoint.level]);
  title.style.setProperty("--level", RISK_COLORS[checkpoint.level]);
  card.append(
    title,
    element("span", "", `Mile ${Math.round(checkpoint.mile)}`),
    element("span", "", `ETA ${formatTime(checkpoint.eta, checkpoint.timezone)}`),
    element(
      "small",
      "",
      `Wind ${Math.round(checkpoint.wind_mph)} mph, gusts ${Math.round(checkpoint.gust_mph)}. ` +
        `Rain ${checkpoint.rain_in_per_hour.toFixed(2)}, snow ${checkpoint.snow_in_per_hour.toFixed(1)} in/hr.`,
    ),
  );
  if (checkpoint.causes.length > 0) {
    title.after(element("span", "", describeCause(checkpoint)));
  }
  return card;
}

/** Everything drawn on the map. React tells it what changed; it owns all MapLibre objects. */
export class TripMap {
  private readonly map: MapLibreMap;
  private readonly events: MapEvents;
  private readonly ready: Promise<void>;
  private readonly canvas = document.createElement("canvas");
  private readonly truck: Marker;
  private popup: Popup | null = null;
  private labels: Marker[] = [];
  private plan: Plan | null = null;
  private selectedId = "";
  private raster: HeatRaster | null = null;
  private image: ImageData | null = null;
  private layer: Layer = "risk";
  private hour = 0;
  private frame = 0;

  constructor(container: HTMLElement, events: MapEvents) {
    this.events = events;
    this.map = new MapLibreMap({
      container,
      style: STYLE_URL,
      center: [-98.6, 39.8],
      zoom: 3.4,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    this.map.touchZoomRotate.disableRotation();
    this.map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    this.map.addControl(
      new AttributionControl({ compact: true }),
      // The forecast bar covers the bottom edge on wide screens.
      window.matchMedia(WIDE_SCREEN).matches ? "top-right" : "bottom-right",
    );
    this.truck = new Marker({ element: element("div", "truck-dot") });
    let usingPlainStyle = false;
    this.map.on("error", () => {
      // Errors after the style has arrived are single tiles, which MapLibre retries itself.
      if (usingPlainStyle || this.map.style.loaded()) return;
      usingPlainStyle = true;
      this.map.setStyle(PLAIN_STYLE);
    });
    this.ready = new Promise((resolve) => {
      this.map.once("load", () => {
        this.addLayers();
        resolve();
      });
    });
  }

  private addLayers() {
    const empty = { type: "FeatureCollection" as const, features: [] };
    const { map } = this;
    map.addSource(LINES, { type: "geojson", data: empty });
    map.addSource(POINTS, { type: "geojson", data: empty });
    const round = { "line-cap": "round", "line-join": "round" } as const;
    map.addLayer({
      id: "routes-casing",
      type: "line",
      source: LINES,
      layout: round,
      paint: { "line-color": "#ffffff", "line-width": 7 },
    });
    map.addLayer({
      id: "routes-line",
      type: "line",
      source: LINES,
      layout: round,
      paint: { "line-color": ["get", "color"], "line-width": 4 },
    });
    map.addLayer({
      id: POINTS,
      type: "circle",
      source: POINTS,
      paint: { "circle-color": "#ffffff", "circle-stroke-color": ["get", "color"] },
    });
    map.on("click", POINTS, (event) => {
      const properties = event.features?.[0]?.properties;
      if (!properties) return;
      event.preventDefault();
      this.events.onSelectCheckpoint(String(properties.route), Number(properties.index));
    });
    map.on("click", "routes-line", (event) => {
      const id: unknown = event.features?.[0]?.properties.route;
      if (!event.defaultPrevented && typeof id === "string") this.events.onSelectRoute(id);
    });
    for (const layer of [POINTS, "routes-line"]) {
      map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
    }
  }

  async showPlan(plan: Plan, selectedId: string): Promise<void> {
    await this.ready;
    this.plan = plan;
    this.closePopup();
    void this.map.getSource<GeoJSONSource>(LINES)?.setData({
      type: "FeatureCollection",
      features: lineFeatures(plan.routes),
    });
    void this.map.getSource<GeoJSONSource>(POINTS)?.setData({
      type: "FeatureCollection",
      features: pointFeatures(plan.routes),
    });
    this.labels.forEach((label) => label.remove());
    const spots = labelPositions(plan.routes);
    this.labels = plan.routes.flatMap((route, index) => {
      const spot = spots[index];
      return spot ? [this.createLabel(route, spot)] : [];
    });
    this.select(selectedId);
    const wide = window.matchMedia(WIDE_SCREEN).matches;
    this.map.fitBounds(boundsOf(plan.routes), {
      padding: wide
        ? { top: 70, right: 80, bottom: 230, left: 460 }
        : { top: 50, right: 40, bottom: 40, left: 40 },
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900,
    });
  }

  private createLabel(route: Route, position: [number, number]): Marker {
    const button = element("button", "route-label");
    button.setAttribute("type", "button");
    button.dataset.route = route.id;
    const dot = element("i", "");
    dot.style.background = RISK_COLORS[route.worst_level];
    button.append(
      dot,
      element("b", "", route.id),
      element("span", "", formatDuration(route.duration_minutes)),
    );
    button.setAttribute(
      "aria-label",
      `Route ${route.id}, ${formatDuration(route.duration_minutes)}, ` +
        `worst risk ${RISK_LABELS[route.worst_level]}`,
    );
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      this.events.onSelectRoute(route.id);
    });
    return new Marker({ element: button, anchor: "bottom", offset: [0, -8] })
      .setLngLat(position)
      .addTo(this.map);
  }

  select(id: string): void {
    this.selectedId = id;
    if (!this.plan) return;
    const { map } = this;
    const selected = isSelected(id);
    map.setLayoutProperty("routes-casing", "line-sort-key", ["case", selected, 1, 0]);
    map.setLayoutProperty("routes-line", "line-sort-key", ["case", selected, 1, 0]);
    map.setPaintProperty("routes-casing", "line-width", ["case", selected, 9, 5]);
    map.setPaintProperty("routes-line", "line-width", ["case", selected, 5.5, 3]);
    map.setPaintProperty("routes-line", "line-opacity", ["case", selected, 1, 0.6]);
    map.setLayoutProperty(POINTS, "circle-sort-key", ["case", selected, 1, 0]);
    map.setPaintProperty(POINTS, "circle-radius", [
      "interpolate", ["linear"], ["zoom"],
      4, ["case", selected, 3.5, 2],
      8, ["case", selected, 6.5, 4],
    ]);
    map.setPaintProperty(POINTS, "circle-stroke-width", ["case", selected, 2.5, 1.5]);
    for (const label of this.labels) {
      const node = label.getElement();
      node.dataset.selected = String(node.dataset.route === id);
    }
    this.moveTruck();
    this.truck.addTo(map);
  }

  showCheckpoint(checkpoint: Checkpoint | null): void {
    this.closePopup();
    if (!checkpoint) return;
    const at: [number, number] = [checkpoint.lon, checkpoint.lat];
    this.popup = new Popup({ offset: 12, closeButton: false, maxWidth: "260px" })
      .setLngLat(at)
      .setDOMContent(checkpointCard(checkpoint))
      .addTo(this.map);
    if (!this.map.getBounds().contains(at)) this.map.easeTo({ center: at });
  }

  private closePopup() {
    this.popup?.remove();
    this.popup = null;
  }

  async showHeatmap(heatmap: Heatmap | null): Promise<void> {
    await this.ready;
    if (this.map.getLayer(HEAT)) this.map.removeLayer(HEAT);
    if (this.map.getSource(HEAT)) this.map.removeSource(HEAT);
    this.raster =
      heatmap && this.plan ? new HeatRaster(heatmap, corridorPoints(this.plan.routes)) : null;
    if (!this.raster) return;
    this.canvas.width = this.raster.width;
    this.canvas.height = this.raster.height;
    this.image = new ImageData(this.raster.width, this.raster.height);
    this.draw();
    this.map.addSource(HEAT, {
      type: "canvas",
      canvas: this.canvas,
      coordinates: this.raster.corners,
      animate: false,
    });
    this.map.addLayer(
      { id: HEAT, type: "raster", source: HEAT, paint: { "raster-fade-duration": 0 } },
      "routes-casing",
    );
  }

  setLayer(layer: Layer): void {
    this.layer = layer;
    this.scheduleDraw();
  }

  setHour(hour: number): void {
    this.hour = hour;
    this.scheduleDraw();
  }

  /** At most one redraw per screen refresh, however fast the slider moves. */
  private scheduleDraw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.moveTruck();
      this.draw();
      // play() uploads the canvas on the next render; pause() then stops the loop.
      const source = this.map.getSource<CanvasSource>(HEAT);
      if (!source) return;
      source.play();
      this.map.once("render", () => source.pause());
    });
  }

  private draw() {
    if (!this.raster || !this.image) return;
    this.raster.paint(this.image.data, this.layer, this.hour);
    // Rewritten every frame, so keeping it off the GPU makes each upload cheaper.
    this.canvas.getContext("2d", { willReadFrequently: true })?.putImageData(this.image, 0, 0);
  }

  private moveTruck() {
    const route = this.plan?.routes.find((item) => item.id === this.selectedId);
    if (route) this.truck.setLngLat(positionAt(route.line, this.hour * 60));
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.map.remove();
  }
}
