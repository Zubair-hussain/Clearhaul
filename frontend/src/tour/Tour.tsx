import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useNarration } from "../hooks/useNarration";
import { useTourLayout } from "../hooks/useTourLayout";
import { TOUR_STEPS, type TourStep } from "./steps";
import { TourArt } from "./TourArt";

const HIGHLIGHT_PADDING = 8;

interface Props {
  onClose: () => void;
  /** Gets the focus back when the tour closes. */
  opener: RefObject<HTMLElement | null>;
}

/** A guided, spoken walk through the page. */
export function Tour({ onClose, opener }: Props) {
  const [index, setIndex] = useState(0);
  const [speaking, setSpeaking] = useState(true);
  const card = useRef<HTMLDivElement>(null);
  const forward = useRef<HTMLButtonElement>(null);
  const step = TOUR_STEPS[index] as TourStep;
  const last = index === TOUR_STEPS.length - 1;
  const placement = useTourLayout(step.target, card);

  const next = () => (last ? onClose() : setIndex(index + 1));
  const back = () => setIndex(Math.max(0, index - 1));

  useNarration({
    source: step.audio,
    playing: speaking,
    onEnded: () => {
      if (!last) next();
    },
    onBlocked: () => setSpeaking(false),
  });

  useEffect(() => {
    const returnTo = opener.current;
    forward.current?.focus({ preventScroll: true });
    return () => returnTo?.focus({ preventScroll: true });
  }, [opener]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") onClose();
    if (event.key === "ArrowRight" && !last) next();
    if (event.key === "ArrowLeft") back();
  };

  const target = placement?.target;
  const arrow = placement?.arrow;
  return (
    <div className="tour" onKeyDown={onKeyDown}>
      <div
        className="tour-spot"
        data-shown={Boolean(target)}
        style={
          target
            ? {
                left: target.left - HIGHLIGHT_PADDING,
                top: target.top - HIGHLIGHT_PADDING,
                width: target.width + HIGHLIGHT_PADDING * 2,
                height: target.height + HIGHLIGHT_PADDING * 2,
              }
            : undefined
        }
      />
      {arrow && (
        <svg className="tour-arrow" aria-hidden="true" key={step.id}>
          <path className="tour-arrow-line" d={arrow.path} pathLength={1} />
          <g transform={`translate(${arrow.tip.x} ${arrow.tip.y}) rotate(${arrow.angle})`}>
            <path className="tour-arrow-head" d="M-13 -8L1 0L-13 8" />
          </g>
        </svg>
      )}
      <div
        className="tour-card"
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        data-placed={placement !== null}
        style={placement ? { translate: `${placement.card.left}px ${placement.card.top}px` } : undefined}
      >
        <TourArt id={step.id} />
        <button type="button" className="tour-close" aria-label="Close guide" onClick={onClose}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
        <div className="tour-words" key={step.id}>
          <h2 id="tour-title">{step.title}</h2>
          <p id="tour-text">{step.text}</p>
          {step.details.length > 0 && (
            <ul>
              {step.details.map((detail, order) => (
                <li key={detail} style={{ animationDelay: `${0.5 + order * 0.25}s` }}>
                  {detail}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="tour-progress" role="img" aria-label={`Step ${index + 1} of ${TOUR_STEPS.length}`}>
          {TOUR_STEPS.map(({ id }, order) => (
            <i key={id} data-done={order <= index} />
          ))}
        </div>
        <div className="tour-actions">
          <button type="button" className="tour-voice" onClick={() => setSpeaking(!speaking)}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {speaking ? (
                <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" />
              ) : (
                <path d="M6 3.5v13l11-6.5z" />
              )}
            </svg>
            {speaking ? "Pause voice" : "Play voice"}
          </button>
          {index > 0 && (
            <button type="button" className="tour-back" onClick={back}>
              Back
            </button>
          )}
          <button type="button" className="tour-next" ref={forward} onClick={next}>
            {last ? "Start planning" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
