import { useCallback, useEffect, useState } from "react";
import type { HourStore } from "../lib/hourStore";

const HOURS_PER_SECOND = 4;

/** Advances the forecast hour on every animation frame while playing. */
export function usePlayback(store: HourStore, lastHour: number) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let previous: number | null = null;
    let frame = requestAnimationFrame(function advance(now) {
      const elapsed = previous === null ? 0 : (now - previous) / 1000;
      previous = now;
      const next = Math.min(lastHour, store.get() + elapsed * HOURS_PER_SECOND);
      store.set(next);
      if (next >= lastHour) setPlaying(false);
      else frame = requestAnimationFrame(advance);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, store, lastHour]);

  const toggle = useCallback(() => {
    if (!playing && store.get() >= lastHour) store.set(0);
    setPlaying(!playing);
  }, [playing, store, lastHour]);

  const pause = useCallback(() => setPlaying(false), []);
  return { playing, toggle, pause };
}
