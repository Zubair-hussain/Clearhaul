import type { Heatmap, Layer } from "../api/types";
import { RISK_COLORS, RISK_LEVELS } from "./risk";

const TARGET_PIXELS = 90_000;
const RAMP_STEPS = 256;
const LEVEL_COUNT = RISK_LEVELS.length;

const MILES_PER_DEGREE = 69;
/** Miles from the road at which the color starts to fade, and where it is gone. */
const FADE_MILES = [12, 32] as const;
/** The fade is measured on every eighth pixel and blended between them. */
const FADE_BLOCK = 8;

export interface LatLon {
  lat: number;
  lon: number;
}

/** Map corners in the order MapLibre expects: clockwise from the north-west. */
export type Corners = [[number, number], [number, number], [number, number], [number, number]];

const toMercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const fromMercator = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;

function smoothstep(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** Position on the five-level scale: 0 is the bottom of Low, 1 the bottom of Moderate, and so on. */
export function severity(value: number, thresholds: number[]): number {
  let lower = 0;
  for (const [index, upper] of thresholds.entries()) {
    if (value < upper) return index + (value - lower) / (upper - lower);
    lower = upper;
  }
  return thresholds.length + Math.min(1, value / lower - 1);
}

/** RGBA colors from calm to No Travel. Calm weather stays faint so the map shows through. */
export function buildRamp(): Uint8ClampedArray {
  const colors = RISK_LEVELS.map((level) =>
    [1, 3, 5].map((start) => parseInt(RISK_COLORS[level].slice(start, start + 2), 16)),
  );
  const ramp = new Uint8ClampedArray(RAMP_STEPS * 4);
  for (let step = 0; step < RAMP_STEPS; step++) {
    const position = (step / (RAMP_STEPS - 1)) * LEVEL_COUNT;
    // Level colors sit in the middle of their band, so a boundary is an even blend.
    const centered = Math.min(LEVEL_COUNT - 1, Math.max(0, position - 0.5));
    const from = colors[Math.floor(centered)] ?? [];
    const to = colors[Math.ceil(centered)] ?? [];
    const share = centered % 1;
    for (let channel = 0; channel < 3; channel++) {
      const start = from[channel] ?? 0;
      ramp[step * 4 + channel] = start + ((to[channel] ?? 0) - start) * share;
    }
    ramp[step * 4 + 3] = 255 * (0.08 + 0.62 * smoothstep(0, 1.4, position));
  }
  return ramp;
}

/**
 * Draws the corridor grid into an RGBA buffer.
 *
 * The four neighbours and weights of every pixel are worked out once. A frame
 * then needs only one pass of multiplications, which keeps the slider at full
 * frame rate.
 */
export class HeatRaster {
  readonly width: number;
  readonly height: number;
  readonly corners: Corners;
  private readonly neighbours: Int32Array;
  private readonly weights: Float32Array;
  private readonly coverage: Uint8ClampedArray;
  private readonly ramp = buildRamp();
  private readonly cells: Float32Array;
  private readonly heatmap: Heatmap;

  constructor(heatmap: Heatmap, road: LatLon[]) {
    this.heatmap = heatmap;
    const { rows, columns, north, west, step } = heatmap;
    // Half a cell of margin leaves room for the edges to fade out.
    const top = toMercator(north + step / 2);
    const bottom = toMercator(north - (rows - 0.5) * step);
    const widthRadians = (columns * step * Math.PI) / 180;
    const aspect = widthRadians / (top - bottom);
    this.width = Math.max(2, Math.round(Math.sqrt(TARGET_PIXELS * aspect)));
    this.height = Math.max(2, Math.round(TARGET_PIXELS / this.width));
    const left = west - step / 2;
    const right = left + columns * step;
    this.corners = [
      [left, fromMercator(top)],
      [right, fromMercator(top)],
      [right, fromMercator(bottom)],
      [left, fromMercator(bottom)],
    ];

    const pixels = this.width * this.height;
    this.neighbours = new Int32Array(pixels * 4);
    this.weights = new Float32Array(pixels * 4);
    this.coverage = new Uint8ClampedArray(pixels);
    this.cells = new Float32Array(rows * columns);
    const filled = heatmap.layers.risk[0] ?? [];

    const latAt = (y: number) => fromMercator(top + ((y + 0.5) / this.height) * (bottom - top));
    const lonAt = (x: number) => left + ((x + 0.5) / this.width) * (right - left);
    const fade = this.measureFade(road, latAt, lonAt);

    for (let y = 0; y < this.height; y++) {
      const lat = latAt(y);
      const row = (north - lat) / step;
      for (let x = 0; x < this.width; x++) {
        const column = ((x + 0.5) / this.width) * columns - 0.5;
        this.preparePixel(y * this.width + x, row, column, filled, fade(x, y));
      }
    }
  }

  /** How visible each pixel is, by its distance from the nearest point on a route. */
  private measureFade(
    road: LatLon[],
    latAt: (y: number) => number,
    lonAt: (x: number) => number,
  ): (x: number, y: number) => number {
    const across = Math.ceil(this.width / FADE_BLOCK) + 1;
    const down = Math.ceil(this.height / FADE_BLOCK) + 1;
    const grid = new Float32Array(across * down);
    for (let j = 0; j < down; j++) {
      const lat = latAt(j * FADE_BLOCK);
      const lonScale = Math.cos((lat * Math.PI) / 180);
      for (let i = 0; i < across; i++) {
        const lon = lonAt(i * FADE_BLOCK);
        let nearest = Infinity;
        for (const point of road) {
          const east = (point.lon - lon) * lonScale;
          const north = point.lat - lat;
          nearest = Math.min(nearest, east * east + north * north);
        }
        const miles = Math.sqrt(nearest) * MILES_PER_DEGREE;
        grid[j * across + i] = 1 - smoothstep(FADE_MILES[0], FADE_MILES[1], miles);
      }
    }
    const at = (i: number, j: number) => grid[j * across + i] ?? 0;
    return (x, y) => {
      const i = Math.floor(x / FADE_BLOCK);
      const j = Math.floor(y / FADE_BLOCK);
      const u = x / FADE_BLOCK - i;
      const v = y / FADE_BLOCK - j;
      const upper = at(i, j) * (1 - u) + at(i + 1, j) * u;
      const lower = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
      return upper * (1 - v) + lower * v;
    };
  }

  private preparePixel(
    pixel: number,
    row: number,
    column: number,
    filled: (number | null)[],
    fade: number,
  ) {
    if (fade === 0) return;
    const { rows, columns } = this.heatmap;
    const top = Math.floor(row);
    const left = Math.floor(column);
    let total = 0;
    for (let corner = 0; corner < 4; corner++) {
      const r = top + (corner >> 1);
      const c = left + (corner & 1);
      if (r < 0 || c < 0 || r >= rows || c >= columns) continue;
      const cell = r * columns + c;
      if (filled[cell] === null) continue;
      const weight = (1 - Math.abs(row - r)) * (1 - Math.abs(column - c));
      this.neighbours[pixel * 4 + corner] = cell;
      this.weights[pixel * 4 + corner] = weight;
      total += weight;
    }
    if (total === 0) return;
    for (let corner = 0; corner < 4; corner++) {
      const index = pixel * 4 + corner;
      this.weights[index] = (this.weights[index] ?? 0) / total;
    }
    this.coverage[pixel] = 255 * fade * smoothstep(0, 0.4, total);
  }

  /** Paint a layer at any moment. Fractions of an hour blend the two nearest frames. */
  paint(target: Uint8ClampedArray, layer: Layer, hour: number): void {
    const frames = this.heatmap.layers[layer];
    const clamped = Math.min(this.heatmap.hours, Math.max(0, hour));
    const first = frames[Math.floor(clamped)] ?? [];
    const second = frames[Math.ceil(clamped)] ?? [];
    const share = clamped % 1;
    const thresholds = this.heatmap.thresholds[layer];
    // Risk is already a level, so it goes to the middle of its band.
    const scale = (value: number) => (layer === "risk" ? value + 0.5 : severity(value, thresholds));
    for (let cell = 0; cell < this.cells.length; cell++) {
      const a = scale(first[cell] ?? 0);
      this.cells[cell] = a + (scale(second[cell] ?? 0) - a) * share;
    }

    const { neighbours, weights, coverage, cells, ramp } = this;
    const toStep = (RAMP_STEPS - 1) / LEVEL_COUNT;
    /* Typed-array reads below stay in range by construction. */
    /* eslint-disable @typescript-eslint/no-non-null-assertion */
    for (let pixel = 0; pixel < coverage.length; pixel++) {
      const out = pixel * 4;
      const covered = coverage[pixel]!;
      if (covered === 0) {
        target[out + 3] = 0;
        continue;
      }
      const value =
        cells[neighbours[out]!]! * weights[out]! +
        cells[neighbours[out + 1]!]! * weights[out + 1]! +
        cells[neighbours[out + 2]!]! * weights[out + 2]! +
        cells[neighbours[out + 3]!]! * weights[out + 3]!;
      const color = Math.round(value * toStep) * 4;
      target[out] = ramp[color]!;
      target[out + 1] = ramp[color + 1]!;
      target[out + 2] = ramp[color + 2]!;
      target[out + 3] = (ramp[color + 3]! * covered) / 255;
    }
    /* eslint-enable @typescript-eslint/no-non-null-assertion */
  }
}
