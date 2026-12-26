import { vi } from "vitest";

type Handler = (event: unknown) => void;

/** Records what the app asks of MapLibre, without drawing anything. */
export class FakeMap {
  static latest: FakeMap;
  sources = new Map<string, Record<string, unknown>>();
  layers = new Set<string>();
  handlers = new Map<string, Handler>();
  canvas = document.createElement("canvas");
  inView = true;
  touchZoomRotate = { disableRotation: vi.fn() };
  addControl = vi.fn();
  fitBounds = vi.fn();
  easeTo = vi.fn();
  setStyle = vi.fn();
  styleLoaded = false;
  style = { loaded: () => this.styleLoaded };
  remove = vi.fn();
  setPaintProperty = vi.fn();
  setLayoutProperty = vi.fn();

  constructor() {
    FakeMap.latest = this;
  }
  on(event: string, layerOrHandler: string | Handler, handler?: Handler) {
    if (typeof layerOrHandler === "function") this.handlers.set(event, layerOrHandler);
    else if (handler) this.handlers.set(`${event} ${layerOrHandler}`, handler);
  }
  once(_event: string, handler: Handler) {
    handler({});
  }
  addSource(id: string, options: Record<string, unknown>) {
    this.sources.set(id, { ...options, setData: vi.fn(), play: vi.fn(), pause: vi.fn() });
  }
  getSource(id: string) {
    return this.sources.get(id);
  }
  removeSource(id: string) {
    this.sources.delete(id);
  }
  addLayer({ id }: { id: string }) {
    this.layers.add(id);
  }
  getLayer(id: string) {
    return this.layers.has(id);
  }
  removeLayer(id: string) {
    this.layers.delete(id);
  }
  getCanvas() {
    return this.canvas;
  }
  getBounds() {
    return { contains: () => this.inView };
  }
}

export class FakeMarker {
  static all: FakeMarker[] = [];
  position: [number, number] | null = null;
  removed = false;
  private readonly node: HTMLElement;

  constructor({ element }: { element: HTMLElement }) {
    this.node = element;
    FakeMarker.all.push(this);
  }
  setLngLat(position: [number, number]) {
    this.position = position;
    return this;
  }
  addTo() {
    return this;
  }
  getElement() {
    return this.node;
  }
  remove() {
    this.removed = true;
  }
}

export class FakePopup {
  static open: FakePopup[] = [];
  content: HTMLElement | null = null;

  setLngLat() {
    return this;
  }
  setDOMContent(content: HTMLElement) {
    this.content = content;
    return this;
  }
  addTo() {
    FakePopup.open.push(this);
    return this;
  }
  remove() {
    FakePopup.open = FakePopup.open.filter((popup) => popup !== this);
  }
}

class FakeControl {
  onAdd = vi.fn();
}

export const fakeMapLibre = {
  Map: FakeMap,
  Marker: FakeMarker,
  Popup: FakePopup,
  AttributionControl: FakeControl,
  NavigationControl: FakeControl,
  setWorkerUrl: vi.fn(),
};
