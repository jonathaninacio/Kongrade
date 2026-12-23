/**
 * The scale and rotate handles, made to follow the mouse: the math on screen points only (pixels, y downward, as the
 * mouse gives them), so it is tested without a window. editor/renderer/viewer.ts reads the mouse and three's handles
 * (TransformControls) and puts the result on the handles' stand-in.
 *
 *   - Stretch (`stretchArrow`, `stretchFactor`): how far the mouse went along the grabbed arrow on screen, outward from
 *     the element's middle. Each axis has an arrow at both ends: pulling either one away from the middle makes the
 *     element bigger, pushing it toward the middle makes it smaller. SCALE_PIXELS_PER_DOUBLE pixels double it, as many
 *     the other way halve it; it never goes through zero, so it never flips (`stretched`). The middle cube, and an arrow
 *     seen end on, grow when the mouse goes right or up.
 *   - Turn (`turnStart`, `turnFurther`): the angle the mouse went around the element's middle on screen, counted on and
 *     on: a full circle of the mouse is a full turn, two circles two turns, so a turn is never stuck at 180°. A ring
 *     seen nearly edge on (RING_EDGE_ON) is too flat to go round: the mouse slides along it instead (`turnAlong`), the
 *     grabbed point of the ring following it, on and on too.
 */

import type { ScreenPoint } from "./labelLayout.ts";

/** How far (pixels) the mouse goes along the arrow to double the stretch; as far the other way halves it. */
export const SCALE_PIXELS_PER_DOUBLE = 250;
/** The smallest stretch a drag can give (a fraction of a unit). */
export const SCALE_MINIMUM = 0.01;
/** Shorter than this on screen (pixels), an axis is seen end on: it has no direction to follow. */
const SHORTEST_ARROW = 0.5;
/** Closer than this to the element's middle (pixels), the mouse's angle around it is too shaky to read. */
export const TURN_DEAD_ZONE = 6;
/**
 * A ring seen this close to edge on (how much its axis points at the camera, from 0 edge on to 1 facing it: about 15°)
 * is too flat to go round on screen: the mouse slides along it instead.
 */
export const RING_EDGE_ON = 0.25;

/**
 * The grabbed arrow's direction on screen, pointing away from the element's middle (a length of 1), from the middle,
 * a point along the axis (`along`, both where they show on screen) and where the arrow was grabbed. Null when the axis
 * is seen end on.
 */
export function stretchArrow(middle: ScreenPoint, along: ScreenPoint, grab: ScreenPoint): ScreenPoint | null {
  const x = along.x - middle.x;
  const y = along.y - middle.y;
  const length = Math.hypot(x, y);
  if (length < SHORTEST_ARROW) {
    return null;
  }
  // The arrow grabbed on the other side of the middle points the other way.
  const side = (grab.x - middle.x) * x + (grab.y - middle.y) * y < 0 ? -1 : 1;
  return { x: (side * x) / length, y: (side * y) / length };
}

/**
 * What the stretch is multiplied by, from where the mouse was pressed to where it is now: along the arrow (outward:
 * bigger), or right and up for the middle cube (`arrow` null).
 */
export function stretchFactor(start: ScreenPoint, now: ScreenPoint, arrow: ScreenPoint | null): number {
  const along = arrow === null ? now.x - start.x + (start.y - now.y) : (now.x - start.x) * arrow.x + (now.y - start.y) * arrow.y;
  return 2 ** (along / SCALE_PIXELS_PER_DOUBLE);
}

/** A stretch multiplied by `factor`, keeping its sign and never smaller than SCALE_MINIMUM (so it never flips). */
export function stretched(value: number, factor: number): number {
  return (Math.sign(value) || 1) * Math.max(SCALE_MINIMUM, Math.abs(value) * factor);
}

/** A turn being dragged: how far the mouse went around the middle so far (radians, counterclockwise on screen). */
export interface TurnDrag {
  readonly middle: ScreenPoint;
  /** The mouse's last angle around the middle that could be read (radians; null: none read yet). */
  readonly last: number | null;
  /** The angle gone so far, counted on and on (radians, counterclockwise on screen; may pass a full turn). */
  readonly total: number;
}

/** The mouse's angle around the middle (radians, counterclockwise on screen), or null too close to it. */
function angleAround(middle: ScreenPoint, pointer: ScreenPoint): number | null {
  const x = pointer.x - middle.x;
  const y = middle.y - pointer.y;
  return Math.hypot(x, y) < TURN_DEAD_ZONE ? null : Math.atan2(y, x);
}

/** A turn's start, where the handle was grabbed: nothing turned yet. */
export function turnStart(middle: ScreenPoint, grab: ScreenPoint): TurnDrag {
  return { middle, last: angleAround(middle, grab), total: 0 };
}

/**
 * The turn once the mouse is at `pointer`: what it went around the middle since its last place is added (the shorter
 * way, under half a turn between two moves of the mouse). Too close to the middle, nothing changes; the first angle
 * read (the handle was grabbed too close to the middle) only starts the count.
 */
export function turnFurther(turn: TurnDrag, pointer: ScreenPoint): TurnDrag {
  const angle = angleAround(turn.middle, pointer);
  if (angle === null) {
    return turn;
  }
  if (turn.last === null) {
    return { ...turn, last: angle };
  }
  let step = angle - turn.last;
  while (step > Math.PI) {
    step -= 2 * Math.PI;
  }
  while (step <= -Math.PI) {
    step += 2 * Math.PI;
  }
  return { middle: turn.middle, last: angle, total: turn.total + step };
}

/**
 * The turn of a ring seen edge on, from where it was grabbed to where the mouse is now: how far the mouse slid along
 * the ring on screen (`tangent`, a length of 1: the way the ring's front goes when it turns forward), against the ring's
 * radius on screen (pixels), so the grabbed point follows the mouse (radians, on and on).
 */
export function turnAlong(start: ScreenPoint, now: ScreenPoint, tangent: ScreenPoint, radius: number): number {
  return ((now.x - start.x) * tangent.x + (now.y - start.y) * tangent.y) / Math.max(radius, 1);
}
