import type { Route } from "../api/types";
import { RISK_COLORS, RISK_LABELS, RISK_LEVELS, riskStretches } from "../lib/risk";

/** The whole trip as one bar, colored by risk at each point along the way. */
export function RiskStrip({ route }: { route: Route }) {
  const summary = RISK_LEVELS.filter((level) => route.miles_by_level[level] > 0)
    .map((level) => `${Math.round(route.miles_by_level[level])} miles ${RISK_LABELS[level]}`)
    .join(", ");
  return (
    <div className="risk-strip" role="img" aria-label={`Risk along the route: ${summary}`}>
      {riskStretches(route.checkpoints).map(({ level, miles }, index) => (
        <span key={index} style={{ flexGrow: miles, background: RISK_COLORS[level] }} />
      ))}
    </div>
  );
}
