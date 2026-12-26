import type { Heatmap, Layer, Plan } from "../api/types";
import type { HourStore } from "../lib/hourStore";
import { LAYER_LABELS } from "../lib/risk";
import { ForecastSlider, ForecastTime } from "./ForecastSlider";
import { Legend } from "./Legend";
import { Segmented } from "./Segmented";

const LAST_HOUR = 48;

const LAYERS = (["risk", "wind", "rain", "snow"] as const).map((value) => ({
  value,
  label: LAYER_LABELS[value],
}));

interface Props {
  plan: Plan;
  heatmap: Heatmap | null;
  error: string | null;
  onRetry: () => void;
  layer: Layer;
  onLayerChange: (layer: Layer) => void;
  store: HourStore;
}

export function ForecastBar(props: Props) {
  const { plan, heatmap, error, onRetry, layer, onLayerChange, store } = props;
  return (
    <section className="forecast" aria-label="Weather forecast">
      <div className="forecast-top">
        <ForecastTime plan={plan} store={store} />
        <Segmented
          label="Weather layer"
          name="layer"
          options={LAYERS}
          value={layer}
          onChange={onLayerChange}
        />
      </div>
      <ForecastSlider
        plan={plan}
        store={store}
        lastHour={heatmap?.hours ?? LAST_HOUR}
        disabled={!heatmap}
      />
      {heatmap && <Legend layer={layer} thresholds={heatmap.thresholds} />}
      {!heatmap && !error && <p role="status">Loading the 48 hour forecast</p>}
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" className="link" onClick={onRetry}>
            Reload forecast
          </button>
        </p>
      )}
    </section>
  );
}
