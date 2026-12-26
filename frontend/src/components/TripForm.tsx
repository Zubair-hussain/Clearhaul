import { useId, useImperativeHandle, useState, type Ref, type SubmitEvent } from "react";
import type { Interval, Place, Trip } from "../api/types";
import { formatZone, nextHour } from "../lib/format";
import { PlaceField } from "./PlaceField";
import { Segmented } from "./Segmented";

const MAX_LOAD_LB = 80_000;

const INTERVALS: { value: Interval; label: string }[] = [
  { value: 10, label: "10 mi" },
  { value: 25, label: "25 mi" },
  { value: 50, label: "50 mi" },
];

const SAMPLE = {
  origin: {
    name: "Seattle",
    detail: "Washington, United States",
    lat: 47.60383,
    lon: -122.33006,
    timezone: "America/Los_Angeles",
  },
  destination: {
    name: "Spokane",
    detail: "Washington, United States",
    lat: 47.65718,
    lon: -117.42351,
    timezone: "America/Los_Angeles",
  },
};

export interface TripFormHandle {
  planSample: () => void;
}

interface Props {
  ref?: Ref<TripFormHandle>;
  busy: boolean;
  serverErrors: Record<string, string>;
  showSample: boolean;
  onSubmit: (trip: Trip) => void;
}

type Errors = Partial<Record<"origin" | "destination" | "departure" | "load_lb", string>>;

export function TripForm({ ref, busy, serverErrors, showSample, onSubmit }: Props) {
  const id = useId();
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  const [chosenDeparture, setChosenDeparture] = useState<string | null>(null);
  const [load, setLoad] = useState("42000");
  const [interval, setInterval] = useState<Interval>(25);
  const [errors, setErrors] = useState<Errors>({});

  // Until a time is chosen, follow the clock at the origin.
  const departure = chosenDeparture ?? nextHour(origin?.timezone);
  const shown: Errors = { ...serverErrors, ...errors };

  const submit = (from: Place | null, to: Place | null) => {
    const loadLb = Number(load);
    const found: Errors = {};
    if (!from) found.origin = "Choose a place from the list.";
    if (!to) found.destination = "Choose a place from the list.";
    if (!departure) found.departure = "Choose a date and time.";
    if (!(loadLb >= 1 && loadLb <= MAX_LOAD_LB)) found.load_lb = "Enter 1 to 80,000 lb.";
    setErrors(found);
    if (from && to && Object.keys(found).length === 0) {
      onSubmit({
        origin: from,
        destination: to,
        departure: chosenDeparture ?? nextHour(from.timezone),
        loadLb,
        interval,
      });
    }
  };

  const onFormSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    submit(origin, destination);
  };

  const planSample = () => {
    setOrigin(SAMPLE.origin);
    setDestination(SAMPLE.destination);
    submit(SAMPLE.origin, SAMPLE.destination);
  };

  useImperativeHandle(ref, () => ({ planSample }));

  return (
    <form className="trip-form" onSubmit={onFormSubmit} noValidate aria-label="Trip details">
      <div className="group">
        <PlaceField
          label="From"
          placeholder="City or address"
          value={origin}
          error={shown.origin}
          onChange={setOrigin}
        />
        <PlaceField
          label="To"
          placeholder="City or address"
          value={destination}
          error={shown.destination}
          onChange={setDestination}
        />
        <div className="row">
          <label htmlFor={`${id}-departure`}>Depart</label>
          <input
            id={`${id}-departure`}
            type="datetime-local"
            value={departure}
            aria-invalid={Boolean(shown.departure)}
            aria-describedby={`${id}-departure-note`}
            onChange={(event) => setChosenDeparture(event.target.value)}
          />
          <p
            className={shown.departure ? "row-error" : "row-note"}
            id={`${id}-departure-note`}
          >
            {shown.departure ?? (origin && formatZone(origin.timezone))}
          </p>
        </div>
        <div className="row">
          <label htmlFor={`${id}-load`}>Load</label>
          <div className="with-unit">
            <input
              id={`${id}-load`}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_LOAD_LB}
              step={500}
              value={load}
              aria-invalid={Boolean(shown.load_lb)}
              aria-describedby={shown.load_lb ? `${id}-load-error` : undefined}
              onChange={(event) => setLoad(event.target.value)}
            />
            <span aria-hidden="true">lb</span>
          </div>
          {shown.load_lb && (
            <p className="row-error" id={`${id}-load-error`}>
              {shown.load_lb}
            </p>
          )}
        </div>
      </div>
      <div className="interval">
        <span>Check weather every</span>
        <Segmented
          label="Check weather every"
          name={`${id}-interval`}
          options={INTERVALS}
          value={interval}
          onChange={setInterval}
        />
      </div>
      <button className="primary" type="submit" disabled={busy}>
        {busy ? "Finding routes" : "Find routes"}
      </button>
      {showSample && (
        <button className="link" type="button" onClick={planSample}>
          Try Seattle to Spokane
        </button>
      )}
    </form>
  );
}
