/**
 * Holds the slider position outside React state. The map listens directly and
 * redraws, while only the forecast bar re-renders.
 */
export interface HourStore {
  get: () => number;
  set: (hour: number) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createHourStore(): HourStore {
  let hour = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => hour,
    set: (next) => {
      if (next === hour) return;
      hour = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
