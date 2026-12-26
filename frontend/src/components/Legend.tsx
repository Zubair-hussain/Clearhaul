import type { Heatmap, Layer } from "../api/types";
import { LAYER_UNITS, RISK_COLORS, RISK_LABELS, RISK_LEVELS } from "../lib/risk";

interface Props {
  layer: Layer;
  thresholds: Heatmap["thresholds"];
}

/** The five risk colors with the value at which each one starts. */
export function Legend({ layer, thresholds }: Props) {
  const edges = thresholds[layer];
  return (
    <ul className="legend" aria-label="Color scale">
      {RISK_LEVELS.map((level, index) => (
        <li key={level}>
          <i style={{ background: RISK_COLORS[level] }} />
          <span>{RISK_LABELS[level]}</span>
          {layer !== "risk" && (
            <small>
              {index === 0 ? `Under ${edges[0]}` : `${edges[index - 1]}+`} {LAYER_UNITS[layer]}
            </small>
          )}
        </li>
      ))}
    </ul>
  );
}
