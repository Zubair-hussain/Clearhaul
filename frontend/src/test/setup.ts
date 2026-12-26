import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom has no drawing surface. The code under test must cope without one.
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

if (!("ImageData" in globalThis)) {
  vi.stubGlobal(
    "ImageData",
    class {
      readonly data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    },
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
