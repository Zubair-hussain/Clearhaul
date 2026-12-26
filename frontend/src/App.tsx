import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { wakeServer } from "./api/client";
import type { Layer, Trip } from "./api/types";
import { ForecastBar } from "./components/ForecastBar";
import { Results } from "./components/Results";
import { TripForm, type TripFormHandle } from "./components/TripForm";
import { useTripPlan } from "./hooks/useTripPlan";
import { createHourStore } from "./lib/hourStore";
import { whenIdle } from "./lib/whenIdle";
import { Tour } from "./tour/Tour";

// The map library is large, so the form becomes usable first.
const MapView = lazy(() => whenIdle().then(() => import("./components/MapView")));

interface Selection {
  routeId: string;
  checkpoint: number | null;
}

const RECOMMENDED: Selection = { routeId: "A", checkpoint: null };

export function App() {
  const { status, plan, error, heatmap, heatmapError, submit, retryHeatmap } = useTripPlan();
  const [selection, setSelection] = useState(RECOMMENDED);
  const [layer, setLayer] = useState<Layer>("risk");
  const [store] = useState(createHourStore);
  const [touring, setTouring] = useState(false);
  const form = useRef<TripFormHandle>(null);
  const guideButton = useRef<HTMLButtonElement>(null);

  useEffect(wakeServer, []);

  const onSubmit = (trip: Trip) => {
    setSelection(RECOMMENDED);
    store.set(0);
    void submit(trip);
  };
  const startTour = () => {
    setTouring(true);
    // Most of the tour explains results, so it needs a planned trip to point at.
    if (!plan && status !== "loading") form.current?.planSample();
  };
  const selectRoute = (routeId: string) => setSelection({ routeId, checkpoint: null });
  const selectCheckpoint = (routeId: string, checkpoint: number) =>
    setSelection({ routeId, checkpoint });

  const route = plan?.routes.find((item) => item.id === selection.routeId);
  const checkpoint =
    selection.checkpoint === null ? null : (route?.checkpoints[selection.checkpoint] ?? null);

  return (
    <>
      <div className="app" inert={touring}>
        <main className="panel">
          <header className="brand">
            <h1>Clearhaul</h1>
            <p>Truck routes planned around the weather.</p>
            <button type="button" className="guide" ref={guideButton} onClick={startTour}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M6 3.5v13l11-6.5z" />
              </svg>
              Guide
            </button>
          </header>
          <TripForm
            ref={form}
            busy={status === "loading"}
            serverErrors={error?.fields ?? {}}
            showSample={status === "idle"}
            onSubmit={onSubmit}
          />
          <div aria-live="polite">
            {status === "loading" && (
              <p className="progress">
                Comparing three routes and their forecasts. Long trips can take half a minute.
              </p>
            )}
            {error && (
              <p className="failure" role="alert">
                {error.message}
              </p>
            )}
          </div>
          {plan && (
            <Results
              plan={plan}
              selectedId={selection.routeId}
              focused={selection.checkpoint}
              onSelectRoute={selectRoute}
              onSelectCheckpoint={selectCheckpoint}
            />
          )}
        </main>
        <div className="stage">
          <Suspense fallback={<div className="map" />}>
            <MapView
              plan={plan}
              heatmap={heatmap}
              layer={layer}
              selectedId={selection.routeId}
              checkpoint={checkpoint}
              store={store}
              onSelectRoute={selectRoute}
              onSelectCheckpoint={selectCheckpoint}
            />
          </Suspense>
          {plan && (
            <ForecastBar
              plan={plan}
              heatmap={heatmap}
              error={heatmapError}
              onRetry={retryHeatmap}
              layer={layer}
              onLayerChange={setLayer}
              store={store}
            />
          )}
        </div>
      </div>
      {touring && <Tour opener={guideButton} onClose={() => setTouring(false)} />}
    </>
  );
}
