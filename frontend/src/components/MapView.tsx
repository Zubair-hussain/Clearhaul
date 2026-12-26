import { useEffect, useRef, useState } from "react";
import type { Checkpoint, Heatmap, Layer, Plan } from "../api/types";
import type { HourStore } from "../lib/hourStore";
import { TripMap } from "../lib/tripMap";

interface Props {
  plan: Plan | null;
  heatmap: Heatmap | null;
  layer: Layer;
  selectedId: string;
  checkpoint: Checkpoint | null;
  store: HourStore;
  onSelectRoute: (id: string) => void;
  onSelectCheckpoint: (routeId: string, index: number) => void;
}

/** Connects React state to the map object. Loaded on demand because MapLibre is large. */
export default function MapView(props: Props) {
  const { plan, heatmap, layer, selectedId, checkpoint, store } = props;
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<TripMap | null>(null);
  const handlers = useRef(props);
  const initialSelection = useRef(selectedId);

  useEffect(() => {
    handlers.current = props;
    initialSelection.current = selectedId;
  });

  useEffect(() => {
    if (!container.current) return;
    const created = new TripMap(container.current, {
      onSelectRoute: (id) => handlers.current.onSelectRoute(id),
      onSelectCheckpoint: (id, index) => handlers.current.onSelectCheckpoint(id, index),
    });
    setMap(created);
    return () => {
      setMap(null);
      created.destroy();
    };
  }, []);

  useEffect(() => {
    if (map && plan) void map.showPlan(plan, initialSelection.current);
  }, [map, plan]);
  useEffect(() => map?.select(selectedId), [map, selectedId]);
  useEffect(() => void map?.showHeatmap(heatmap), [map, heatmap]);
  useEffect(() => map?.setLayer(layer), [map, layer]);
  useEffect(() => map?.showCheckpoint(checkpoint), [map, checkpoint]);
  useEffect(() => {
    if (!map) return;
    const update = () => map.setHour(store.get());
    update();
    return store.subscribe(update);
  }, [map, store]);

  return <div className="map" ref={container} role="region" aria-label="Route map" />;
}
