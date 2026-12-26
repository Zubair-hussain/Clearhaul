import type { Route } from "../api/types";
import { formatTime } from "../lib/format";
import { describeCause, RISK_COLORS, RISK_LABELS } from "../lib/risk";

interface Props {
  route: Route;
  focused: number | null;
  onFocus: (index: number) => void;
}

export function CheckpointList({ route, focused, onFocus }: Props) {
  return (
    <section className="checkpoints" aria-label={`Checkpoints on route ${route.id}`}>
      <h2>Checkpoints on route {route.id}</h2>
      <ol>
        {route.checkpoints.map((checkpoint, index) => (
          <li key={checkpoint.mile}>
            <button
              type="button"
              aria-current={index === focused}
              onClick={() => onFocus(index)}
            >
              <i style={{ background: RISK_COLORS[checkpoint.level] }} />
              <span className="checkpoint-mile">Mile {Math.round(checkpoint.mile)}</span>
              <span className="checkpoint-level">{RISK_LABELS[checkpoint.level]}</span>
              <span className="checkpoint-eta">
                {formatTime(checkpoint.eta, checkpoint.timezone)}
              </span>
              <span className="checkpoint-cause">{describeCause(checkpoint)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
