import { expect, it } from "vitest";
import { heatmap } from "../test/fixtures";
import { buildRamp, HeatRaster, severity } from "./heatRaster";

const wind = heatmap.thresholds.wind;
const road = [
  { lat: 47, lon: -122 },
  { lat: 47, lon: -121 },
  { lat: 47, lon: -120 },
];
const raster = new HeatRaster(heatmap, road);

function paint(layer: "risk" | "wind", hour: number) {
  const pixels = new Uint8ClampedArray(raster.width * raster.height * 4);
  raster.paint(pixels, layer, hour);
  return (lat: number, lon: number) => {
    const [[west, north], [east], [, south]] = raster.corners;
    const y = (value: number) => Math.log(Math.tan(Math.PI / 4 + (value * Math.PI) / 360));
    const column = Math.floor(((lon - west) / (east - west)) * raster.width);
    const row = Math.floor(((y(north) - y(lat)) / (y(north) - y(south))) * raster.height);
    return [...pixels.slice((row * raster.width + column) * 4, (row * raster.width + column) * 4 + 4)];
  };
}

it("maps values onto the five bands", () => {
  expect(severity(0, wind)).toBe(0);
  expect(severity(12.5, wind)).toBe(0.5);
  expect(severity(25, wind)).toBe(1);
  expect(severity(40, wind)).toBe(2.5);
  expect(severity(55, wind)).toBe(4);
  expect(severity(500, wind)).toBe(5);
});

it("runs from faint green to solid purple", () => {
  const ramp = buildRamp();
  expect([...ramp.slice(0, 3)]).toEqual([48, 177, 88]);
  expect([...ramp.slice(-4, -1)]).toEqual([122, 31, 107]);
  expect(ramp[3]).toBeLessThan(ramp[ramp.length - 1]!);
});

it("covers the grid with half a cell of margin", () => {
  const [northWest, , southEast] = raster.corners;
  expect(northWest[0]).toBeCloseTo(-122.5);
  expect(northWest[1]).toBeCloseTo(48.5);
  expect(southEast[0]).toBeCloseTo(-119.5);
  expect(southEast[1]).toBeCloseTo(46.5);
});

it("paints cells at their own position", () => {
  const at = paint("risk", 0);
  const [red, green, blue, alpha] = at(47, -121);
  expect(Math.abs(red! - 122) + Math.abs(green! - 31) + Math.abs(blue! - 107)).toBeLessThan(6);
  expect(alpha).toBeGreaterThan(150);
});

it("fades out away from the road", () => {
  expect(paint("risk", 0)(48.4, -120)[3]).toBe(0);
});

it("blends between hours", () => {
  const color = (hour: number) => paint("wind", hour)(47, -121).slice(0, 3).join();
  expect(color(3.5)).not.toBe(color(3));
  expect(color(3.5)).not.toBe(color(4));
});

it("holds the first and last frame outside the forecast", () => {
  expect(paint("wind", -5)(47, -121)).toEqual(paint("wind", 0)(47, -121));
  expect(paint("wind", 99)(47, -121)).toEqual(paint("wind", 48)(47, -121));
});
