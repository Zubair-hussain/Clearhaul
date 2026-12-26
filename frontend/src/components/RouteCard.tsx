import type { Route } from "../api/types";
import { formatDuration, formatMiles, formatTime } from "../lib/format";
import { RISK_COLORS, RISK_LABELS, RISK_LEVELS } from "../lib/risk";
import { RiskStrip } from "./RiskStrip";

interface Props {
  route: Route;
  /** Text shown only on the route the app recommends. */
  recommendation: string | null;
  selected: boolean;
  onSelect: () => void;
}

export function RouteCard({ route, recommendation, selected, onSelect }: Props) {
  const riskyLevels = RISK_LEVELS.slice(1).filter((level) => route.miles_by_level[level] > 0);
  return (
    <article className="route-card" data-selected={selected}>
      <button type="button" aria-pressed={selected} onClick={onSelect}>
        <span className="route-heading">
          <span className="route-letter">{route.id}</span>
          <span className="route-name">{route.name}</span>
          <span className="route-duration">{formatDuration(route.duration_minutes)}</span>
        </span>
        <span className="route-meta">
          {formatMiles(route.distance_miles)}, arrives{" "}
          {formatTime(route.arrival, route.arrival_timezone)}
        </span>
      </button>
      <RiskStrip route={route} />
      <ul className="route-risk">
        {riskyLevels.length === 0 && <li>Low risk all the way</li>}
        {riskyLevels.map((level) => (
          <li key={level}>
            <i style={{ background: RISK_COLORS[level] }} />
            {formatMiles(route.miles_by_level[level])} {RISK_LABELS[level]}
          </li>
        ))}
        <li>Average {route.average_risk.toFixed(2)} of 4</li>
      </ul>
      {recommendation && <p className="route-reason">{recommendation}</p>}
    </article>
  );
}
