import { useEffect, useState } from "react";
import { searchPlaces } from "../api/client";
import type { Place } from "../api/types";

const DEBOUNCE_MS = 220;

interface Result {
  query: string;
  places: Place[];
  failed: boolean;
}

/** Suggestions for the text, looked up once typing pauses. */
export function usePlaceSearch(query: string, enabled: boolean) {
  const [result, setResult] = useState<Result>({ query: "", places: [], failed: false });
  const text = query.trim();
  const active = enabled && text.length >= 2;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(text, controller.signal)
        .then((places) => setResult({ query: text, places, failed: false }))
        .catch(() => {
          if (!controller.signal.aborted) setResult({ query: text, places: [], failed: true });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, active]);

  const settled = active && result.query === text;
  return {
    // Earlier suggestions stay up while the next ones load, so the list does not flicker.
    places: active ? result.places : [],
    settled,
    failed: settled && result.failed,
  };
}
