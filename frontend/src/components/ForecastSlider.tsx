import { useSyncExternalStore } from "react";
import type { Plan } from "../api/types";
import { usePlayback } from "../hooks/usePlayback";
import { addHours, formatDuration, formatTime } from "../lib/format";
import type { HourStore } from "../lib/hourStore";

const TICKS = [0, 12, 24, 36, 48];

function describe(plan: Plan, hour: number) {
  return {
    time: formatTime(addHours(plan.departure, hour), plan.departure_timezone),
    offset: hour < 0.02 ? "At departure" : `${formatDuration(hour * 60)} after departure`,
  };
}

interface Props {
  plan: Plan;
  store: HourStore;
}

/** The forecast time in words. */
export function ForecastTime({ plan, store }: Props) {
  const { time, offset } = describe(plan, useSyncExternalStore(store.subscribe, store.get));
  return (
    <div className="forecast-time">
      <strong>{time}</strong>
      <span>{offset}</span>
    </div>
  );
}

/** Play button and slider. Kept small because it re-renders on every step. */
export function ForecastSlider(props: Props & { lastHour: number; disabled: boolean }) {
  const { plan, store, lastHour, disabled } = props;
  const hour = useSyncExternalStore(store.subscribe, store.get);
  const { playing, toggle, pause } = usePlayback(store, lastHour);
  const { time, offset } = describe(plan, hour);

  return (
    <div className="forecast-slider">
      <button
        type="button"
        className="play"
        aria-label={playing ? "Pause forecast" : "Play forecast"}
        disabled={disabled}
        onClick={toggle}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          {playing ? <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" /> : <path d="M6 3.5v13l11-6.5z" />}
        </svg>
      </button>
      <div className="track">
        <input
          type="range"
          min={0}
          max={lastHour}
          step="any"
          value={hour}
          disabled={disabled}
          aria-label="Hours after departure"
          aria-valuetext={`${offset}, ${time}`}
          style={{ "--progress": `${(hour / lastHour) * 100}%` }}
          onKeyDown={(event) => {
            const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            pause();
            store.set(Math.min(lastHour, Math.max(0, Math.round(hour + step))));
          }}
          onChange={(event) => {
            pause();
            store.set(Number(event.target.value));
          }}
        />
        <div className="ticks" aria-hidden="true">
          {TICKS.map((tick) => (
            <span key={tick}>{tick} h</span>
          ))}
        </div>
      </div>
    </div>
  );
}
