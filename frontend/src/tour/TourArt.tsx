import type { ReactNode } from "react";
import type { RiskLevel } from "../api/types";
import { RISK_COLORS, RISK_LABELS, RISK_LEVELS } from "../lib/risk";
import type { TourStepId } from "./steps";

const ROAD = "M24 88 C70 88 74 34 128 34 S190 92 236 80 S282 34 300 34";
const DOTS = [36, 84, 132, 180, 228, 276];

const delay = (index: number) => ({ animationDelay: `${0.25 + index * 0.14}s` });

function Road() {
  return (
    <>
      <path className="art-road" d={ROAD} />
      <path className="art-route" d={ROAD} pathLength={1} />
      <circle className="art-end" cx={24} cy={88} r={6} />
      <circle className="art-end" cx={300} cy={34} r={6} />
      <g className="art-truck" style={{ offsetPath: `path("${ROAD}")` }}>
        <rect x={-17} y={-9} width={22} height={16} rx={3} />
        <path d="M7 -5h6l5 6v6H7z" />
        <circle cx={-9} cy={8} r={3.5} />
        <circle cx={11} cy={8} r={3.5} />
      </g>
    </>
  );
}

function Form() {
  return (
    <>
      {["From", "To", "Load"].map((label, index) => (
        <g key={label} transform={`translate(60 ${14 + index * 33})`}>
          <rect className="art-field" width={204} height={27} rx={8} />
          <text x={12} y={18}>
            {label}
          </text>
          <rect
            className="art-type"
            style={{ animationDelay: `${0.3 + index * 0.7}s` }}
            x={62}
            y={10}
            width={[108, 82, 54][index]}
            height={8}
            rx={4}
          />
        </g>
      ))}
    </>
  );
}

function Interval() {
  return (
    <>
      <path className="art-road" d="M24 62H300" />
      {DOTS.map((x, index) => (
        <g key={x} className="art-pop" style={delay(index)}>
          <circle className="art-dot" cx={x} cy={62} r={9} />
          <text x={x} y={94} textAnchor="middle">
            {index * 25}
          </text>
        </g>
      ))}
    </>
  );
}

const BARS: [string, RiskLevel[]][] = [
  ["A", ["low", "low", "low", "moderate", "low"]],
  ["B", ["low", "moderate", "high", "low", "low"]],
  ["C", ["low", "severe", "high", "moderate", "low"]],
];

function Routes() {
  return (
    <>
      {BARS.map(([letter, levels], row) => (
        <g key={letter} className="art-pop" style={delay(row * 2)}>
          <circle className="art-letter" cx={42} cy={26 + row * 35} r={12} />
          <text className="art-on-dark" x={42} y={30.5 + row * 35} textAnchor="middle">
            {letter}
          </text>
          {levels.map((level, index) => (
            <rect
              key={index}
              x={66 + index * 42}
              y={21 + row * 35}
              width={40}
              height={10}
              rx={3}
              fill={RISK_COLORS[level]}
            />
          ))}
        </g>
      ))}
      <rect className="art-pick" x={22} y={7} width={262} height={38} rx={12} />
    </>
  );
}

const STOPS: [string, RiskLevel][] = [
  ["8:00", "low"],
  ["8:27", "low"],
  ["8:55", "moderate"],
  ["9:24", "high"],
  ["9:50", "low"],
];

function Checkpoints() {
  return (
    <>
      <path className="art-road" d="M36 74H288" />
      {STOPS.map(([time, level], index) => (
        <g key={time} className="art-pop" style={delay(index * 1.6)}>
          <rect className="art-field" x={13 + index * 63} y={22} width={46} height={24} rx={8} />
          <text x={36 + index * 63} y={38} textAnchor="middle">
            {time}
          </text>
          <circle className="art-dot" cx={36 + index * 63} cy={74} r={9} stroke={RISK_COLORS[level]} />
        </g>
      ))}
    </>
  );
}

function RiskScale() {
  return (
    <>
      {RISK_LEVELS.map((level, index) => (
        <g key={level} className="art-pop" style={delay(index * 1.8)}>
          <circle cx={34 + index * 64} cy={46} r={18} fill={RISK_COLORS[level]} />
          <text x={34 + index * 64} y={86} textAnchor="middle">
            {RISK_LABELS[level]}
          </text>
        </g>
      ))}
    </>
  );
}

function Forecast() {
  return (
    <>
      <g className="art-cloud">
        <circle cx={-16} cy={0} r={15} />
        <circle cx={4} cy={-9} r={19} />
        <circle cx={24} cy={0} r={14} />
        <rect x={-18} y={-2} width={44} height={16} rx={8} />
      </g>
      <path className="art-road" d="M36 92H288" />
      <circle className="art-thumb" cx={0} cy={92} r={11} />
    </>
  );
}

const SCENES: Record<TourStepId, () => ReactNode> = {
  welcome: Road,
  trip: Form,
  interval: Interval,
  routes: Routes,
  checkpoints: Checkpoints,
  map: RiskScale,
  forecast: Forecast,
  done: Road,
};

/** A small moving picture of what the current step does. */
export function TourArt({ id }: { id: TourStepId }) {
  const Scene = SCENES[id];
  return (
    <svg className="tour-art" viewBox="0 6 324 106" aria-hidden="true" key={id}>
      <Scene />
    </svg>
  );
}
