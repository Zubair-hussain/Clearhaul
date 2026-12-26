import { useEffect, useState, type RefObject } from "react";
import { layoutTour, type Box, type TourLayout } from "../lib/tourLayout";

/** Matches the breakpoint in styles.css where the panel moves below the map. */
const NARROW = "(max-width: 899px)";

export interface TourPlacement extends TourLayout {
  target: Box | null;
}

function boxOf(element: Element | null): Box | null {
  if (!element) return null;
  const { left, top, width, height } = element.getBoundingClientRect();
  if (width === 0 || height === 0) return null;
  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/**
 * Follows the element a tour step points at. It checks on every frame, because the
 * target can appear late, scroll, or move when the page around it changes.
 */
export function useTourLayout(selector: string | null, card: RefObject<HTMLElement | null>) {
  const [placement, setPlacement] = useState<TourPlacement | null>(null);

  useEffect(() => {
    let scrolled = false;
    let last = "";
    let frame = requestAnimationFrame(function follow() {
      frame = requestAnimationFrame(follow);
      const element = selector ? document.querySelector(selector) : null;
      if (element && !scrolled) {
        scrolled = true;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // On a phone the card needs the lower part of the screen.
        const block = window.matchMedia(NARROW).matches ? "start" : "center";
        element.scrollIntoView({ block, behavior: calm ? "auto" : "smooth" });
      }
      const size = {
        width: card.current?.offsetWidth ?? 0,
        height: card.current?.offsetHeight ?? 0,
      };
      const target = boxOf(element);
      const view = { width: window.innerWidth, height: window.innerHeight };
      const next = { target, ...layoutTour(target, size, view) };
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setPlacement(next);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selector, card]);

  return placement;
}
