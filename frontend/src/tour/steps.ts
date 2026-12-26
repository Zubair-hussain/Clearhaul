import steps from "./steps.json";

export type TourStepId =
  "welcome" | "trip" | "interval" | "routes" | "checkpoints" | "map" | "forecast" | "done";

export interface TourStep {
  id: TourStepId;
  /** Selector of the element to point at. Steps without one sit in the middle. */
  target: string | null;
  title: string;
  /** Shown on the card and spoken word for word. */
  text: string;
  details: string[];
  audio: string;
}

const RECORDINGS = import.meta.glob<string>("../assets/tour/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
});

export const TOUR_STEPS = steps.map((step) => ({
  ...step,
  audio: RECORDINGS[`../assets/tour/${step.id}.mp3`],
})) as TourStep[];
