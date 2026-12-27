/**
 * What a drag of the mouse does with the handles that stretch and turn an element.
 *
 * A stretch follows the arrow that the user grabbed, as the screen shows it. Away from the element, the element gets
 * larger. A turn follows the mouse around the middle of the element. It has no limit: two circles of the mouse are two
 * turns. But a ring that is seen from its side is almost a line, so the mouse cannot go around it. The mouse then
 * slides along it.
 */

import type { ScreenPoint } from "./screenTypes.ts";

/**
 * How far the mouse goes to make the element twice larger, in pixels. The other way, the element gets twice smaller.
 */
export const SCALE_PIXELS_PER_DOUBLE = 250;
/** An element is never smaller than this part of its own size. So it never turns inside out. */
export const SCALE_MINIMUM = 0.01;
/** An arrow that is shorter than this on the screen, in pixels, points at the camera: it has no direction to follow. */
const SHORTEST_ARROW = 0.5;
/** Closer than this to the middle, in pixels, the smallest move of the mouse would turn the element a lot. */
export const TURN_DEAD_ZONE = 6;
/**
 * How much the axis of a ring points at the camera, from 0 to 1. Below this limit, about 15 degrees, the mouse slides
 * along the ring.
 */
export const RING_EDGE_ON = 0.25;

const FULL_TURN = 2 * Math.PI;

/**
 * The direction of the arrow that the user grabbed, away from the middle of the element. Its length is 1. Null when the
 * arrow points at the camera. `along` is another point of the axis. An axis has an arrow at each end, and `grab` tells
 * which one it is.
 */
export function stretchArrow(middle: ScreenPoint, along: ScreenPoint, grab: ScreenPoint): ScreenPoint | null {
  const [x, y] = [along.x - middle.x, along.y - middle.y];
  const length = Math.hypot(x, y);
  if (length < SHORTEST_ARROW) {
    return null;
  }
  const side = (grab.x - middle.x) * x + (grab.y - middle.y) * y < 0 ? -1 : 1;
  return { x: (side * x) / length, y: (side * y) / length };
}

/**
 * What the size is multiplied by. Without an arrow, as for the cube in the middle, the element gets larger when the
 * mouse goes right or up.
 */
export function stretchFactor(start: ScreenPoint, now: ScreenPoint, arrow: ScreenPoint | null): number {
  const [x, y] = [now.x - start.x, now.y - start.y];
  const along = arrow === null ? x - y : x * arrow.x + y * arrow.y;
  return 2 ** (along / SCALE_PIXELS_PER_DOUBLE);
}

/** The new size. It keeps its sign. */
export function stretched(size: number, factor: number): number {
  return (Math.sign(size) || 1) * Math.max(SCALE_MINIMUM, Math.abs(size) * factor);
}

/** A turn that the user is making. The angles are in radians, and grow counterclockwise. */
export interface TurnDrag {
  readonly middle: ScreenPoint;
  /** The last angle of the mouse around the middle. Null while the mouse has always been too close to the middle. */
  readonly last: number | null;
  /** How far the mouse has gone around the middle. */
  readonly total: number;
}

export function turnStart(middle: ScreenPoint, grab: ScreenPoint): TurnDrag {
  return { middle, last: angleAround(middle, grab), total: 0 };
}

/** The turn once the mouse is at `mouse`. Nothing changes while the mouse is too close to the middle. */
export function turnFurther(turn: TurnDrag, mouse: ScreenPoint): TurnDrag {
  const angle = angleAround(turn.middle, mouse);
  if (angle === null) {
    return turn;
  }
  return { ...turn, last: angle, total: turn.last === null ? turn.total : turn.total + shortestTurn(angle - turn.last) };
}

/** The same angle, by the shorter way: more than minus half a turn, and half a turn at most. */
function shortestTurn(angle: number): number {
  let turn = angle;
  while (turn > Math.PI) {
    turn -= FULL_TURN;
  }
  while (turn <= -Math.PI) {
    turn += FULL_TURN;
  }
  return turn;
}

/** The angle of the mouse around the middle. Null when the mouse is too close to it. */
function angleAround(middle: ScreenPoint, mouse: ScreenPoint): number | null {
  const [x, y] = [mouse.x - middle.x, middle.y - mouse.y];
  return Math.hypot(x, y) < TURN_DEAD_ZONE ? null : Math.atan2(y, x);
}

/**
 * The turn of a ring that is seen from its side, in radians. `tangent` is the way that the front of the ring goes on
 * the screen when it turns forwards. Its length is 1. `radius` is the radius of the ring on the screen, in pixels. The
 * point that the user grabbed follows the mouse.
 */
export function turnAlong(start: ScreenPoint, now: ScreenPoint, tangent: ScreenPoint, radius: number): number {
  return ((now.x - start.x) * tangent.x + (now.y - start.y) * tangent.y) / Math.max(radius, 1);
}
