import type { Plan } from "../api/types";
import { CheckpointList } from "./CheckpointList";
import { RouteCard } from "./RouteCard";

interface Props {
  plan: Plan;
  selectedId: string;
  focused: number | null;
  onSelectRoute: (id: string) => void;
  onSelectCheckpoint: (routeId: string, index: number) => void;
}

export function Results({ plan, selectedId, focused, onSelectRoute, onSelectCheckpoint }: Props) {
  const { recommendation, routes, notices } = plan;
  const selected = routes.find((route) => route.id === selectedId);
  return (
    <div className="results">
      <header className="verdict" data-blocked={!recommendation.can_travel}>
        <h2>
          {recommendation.can_travel
            ? `Take route ${recommendation.route_id}`
            : "Do not depart at this time"}
        </h2>
        {!recommendation.can_travel && (
          <p>Every route meets No Travel conditions. Try a later departure or a lighter load.</p>
        )}
      </header>
      {notices.map((notice) => (
        <p className="notice" key={notice}>
          {notice}
        </p>
      ))}
      {routes.map((route) => (
        <RouteCard
          key={route.id}
          route={route}
          recommendation={route.id === recommendation.route_id ? recommendation.reason : null}
          selected={route.id === selectedId}
          onSelect={() => onSelectRoute(route.id)}
        />
      ))}
      {selected && (
        <CheckpointList
          route={selected}
          focused={focused}
          onFocus={(index) => onSelectCheckpoint(selected.id, index)}
        />
      )}
    </div>
  );
}
