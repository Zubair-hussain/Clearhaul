export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Size {
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

export interface Arrow {
  path: string;
  tip: Point;
  /** Direction of the arrow head in degrees, where 0 points right. */
  angle: number;
}

export interface TourLayout {
  card: { left: number; top: number };
  arrow: Arrow | null;
}

/** Room between the card and its target, which the arrow fills. */
const GAP = 68;
const EDGE = 12;
/** Space the highlight adds around the target, plus a little air. */
const TIP_OFFSET = 14;
const SHORTEST_ARROW = 18;
const BEND = 0.22;

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(value, Math.max(low, high)));

function arrowBetween(from: Point, to: Point): Arrow | null {
  const across = to.x - from.x;
  const down = to.y - from.y;
  if (Math.hypot(across, down) < SHORTEST_ARROW) return null;
  const control = {
    x: (from.x + to.x) / 2 + down * BEND,
    y: (from.y + to.y) / 2 - across * BEND,
  };
  const round = Math.round;
  return {
    path: `M${round(from.x)} ${round(from.y)} Q${round(control.x)} ${round(control.y)} ${round(to.x)} ${round(to.y)}`,
    tip: { x: round(to.x), y: round(to.y) },
    angle: round((Math.atan2(to.y - control.y, to.x - control.x) * 180) / Math.PI),
  };
}

/** Places the card beside its target, on the first side with room, and joins them with an arrow. */
export function layoutTour(target: Box | null, card: Size, view: Size): TourLayout {
  const centered = {
    left: Math.round((view.width - card.width) / 2),
    top: Math.round((view.height - card.height) / 2),
  };
  if (!target) return { card: centered, arrow: null };

  const middle = { x: target.left + target.width / 2, y: target.top + target.height / 2 };
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const lastLeft = view.width - card.width - EDGE;
  const lastTop = view.height - card.height - EDGE;
  const alignedTop = Math.round(clamp(middle.y - card.height / 2, EDGE, lastTop));
  const alignedLeft = Math.round(clamp(middle.x - card.width / 2, EDGE, lastLeft));

  const beside = (left: number, startX: number, endX: number): TourLayout => ({
    card: { left: Math.round(left), top: alignedTop },
    arrow: arrowBetween(
      { x: startX, y: alignedTop + card.height / 2 },
      { x: endX, y: middle.y },
    ),
  });
  const stacked = (top: number, startY: number, endY: number): TourLayout => ({
    card: { left: alignedLeft, top: Math.round(top) },
    arrow: arrowBetween(
      { x: alignedLeft + card.width / 2, y: startY },
      { x: clamp(alignedLeft + card.width / 2, target.left + EDGE, right - EDGE), y: endY },
    ),
  });

  const onRight = right + GAP;
  if (onRight <= lastLeft) return beside(onRight, onRight, right + TIP_OFFSET);
  const onLeft = target.left - GAP - card.width;
  if (onLeft >= EDGE) return beside(onLeft, onLeft + card.width, target.left - TIP_OFFSET);
  const above = target.top - GAP - card.height;
  if (above >= EDGE) return stacked(above, above + card.height, target.top - TIP_OFFSET);
  const below = bottom + GAP;
  if (below <= lastTop) return stacked(below, below, bottom + TIP_OFFSET);

  // Small screens: keep the card on the side with more room.
  const lower = middle.y < view.height / 2;
  const top = lower ? lastTop : EDGE;
  const startY = lower ? top : top + card.height;
  const endY = lower ? bottom + TIP_OFFSET : target.top - TIP_OFFSET;
  const placed = stacked(top, startY, endY);
  const hasRoom = lower ? endY < startY : endY > startY;
  return hasRoom ? placed : { ...placed, arrow: null };
}
