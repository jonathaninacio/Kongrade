/**
 * The labels that float over the elements of the 3D view: how large each one is, and where it goes.
 *
 * Two labels never cover each other, so the user can always click each one. The label that is nearest to the middle of
 * the view gets the place it wants. The others move away from the middle until they find a free place. As they all move
 * outwards, a label keeps its neighbours on the same sides when the user zooms.
 */

import type { ScreenPoint, ScreenRectangle } from "./screenTypes.ts";

/** A label, and the point that it wants to be centred on. */
export interface WantedLabel extends ScreenPoint {
  readonly width: number;
  readonly height: number;
}

/** The part of the screen where the labels can go. */
export interface ScreenArea {
  readonly width: number;
  readonly height: number;
  /** The windows that float over the view. A label never goes behind them. */
  readonly blocked?: readonly ScreenRectangle[];
  /** The point that the labels move away from. By default, it is the middle of the area. */
  readonly center?: ScreenPoint;
}

/** Far from the camera, a label becomes a dot: a small square of its colour. */
export type LabelAppearance = { readonly kind: "label"; readonly scale: number } | { readonly kind: "dot" };

/** Up to this distance from the camera, in metres, a label has its full size. Then it gets smaller. */
const FULL_SIZE_UNTIL = 120;
/** From this distance, a label is a dot. */
const DOT_FROM = 350;
const SMALLEST_SCALE = 0.55;

/** The most labels to show together: the nearest ones. The dots do not count. */
export const MAX_SHOWN_LABELS = 60;

/** The space between two labels, in pixels. */
const GAP = 3;
/** How many places a label tries before it gives up. */
const MOST_STEPS = 12;
/** A label that is this close to the middle, in pixels, has no direction to go away. It goes up. */
const AT_THE_MIDDLE = 1e-6;

export function labelAppearance(distance: number): LabelAppearance {
  if (distance >= DOT_FROM) {
    return { kind: "dot" };
  }
  const shrink = Math.max(0, (distance - FULL_SIZE_UNTIL) / (DOT_FROM - FULL_SIZE_UNTIL));
  return { kind: "label", scale: 1 - shrink * (1 - SMALLEST_SCALE) };
}

/** The top left corner of each label. Null when there is no free place for it. The first labels choose first. */
export function placeLabels(wanted: readonly WantedLabel[], area: ScreenArea): (ScreenPoint | null)[] {
  const taken: ScreenRectangle[] = [];
  const center = area.center ?? { x: area.width / 2, y: area.height / 2 };
  return wanted.map((label) => {
    const place = freePlace(label, stepAwayFrom(center, label), area, taken);
    if (place === null) {
      return null;
    }
    taken.push(place);
    return { x: place.left, y: place.top };
  });
}

/** One step moves the label by its own size, away from the middle. */
function stepAwayFrom(center: ScreenPoint, { x, y, width, height }: WantedLabel): ScreenPoint {
  const [outX, outY] = [x - center.x, y - center.y];
  const distance = Math.hypot(outX, outY);
  const [directionX, directionY] = distance < AT_THE_MIDDLE ? [0, -1] : [outX / distance, outY / distance];
  const length = Math.min(
    directionX === 0 ? Infinity : (width + GAP) / Math.abs(directionX),
    directionY === 0 ? Infinity : (height + GAP) / Math.abs(directionY),
  );
  return { x: directionX * length, y: directionY * length };
}

function freePlace({ x, y, width, height }: WantedLabel, step: ScreenPoint, area: ScreenArea, taken: readonly ScreenRectangle[]): ScreenRectangle | null {
  for (let steps = 0; steps <= MOST_STEPS; steps++) {
    const left = Math.round(x - width / 2 + step.x * steps);
    const top = Math.round(y - height / 2 + step.y * steps);
    const place = { left, top, right: left + width, bottom: top + height };
    if (isFree(place, area, taken)) {
      return place;
    }
  }
  return null;
}

function isFree(place: ScreenRectangle, { width, height, blocked = [] }: ScreenArea, taken: readonly ScreenRectangle[]): boolean {
  const isInside = place.left >= 0 && place.top >= 0 && place.right <= width && place.bottom <= height;
  return isInside && blocked.every((window) => areApart(place, window, 0)) && taken.every((label) => areApart(place, label, GAP));
}

function areApart(first: ScreenRectangle, second: ScreenRectangle, gap: number): boolean {
  const isApartAcross = first.right + gap <= second.left || second.right + gap <= first.left;
  const isApartDown = first.bottom + gap <= second.top || second.bottom + gap <= first.top;
  return isApartAcross || isApartDown;
}
