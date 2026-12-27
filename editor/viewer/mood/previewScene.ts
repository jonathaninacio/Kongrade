/**
 * The small scene that shows what the settings of a mood do: a ball for DK, three boxes farther and farther away, and
 * the ground.
 *
 * It is drawn by following rays of light. This file says what a ray meets first.
 */

import type { Box } from "../../../core/geometry/box.ts";
import { AXIS_INDEXES, type AxisIndex, dotProduct, mapVector, stepBetween, type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";

/** What a ray meets. */
export interface Hit {
  readonly distance: number;
  /** The way that the surface faces. */
  readonly normal: Vector3;
  /** The colour of the surface in a white light. */
  readonly colour: Vector3;
}

/** The camera is 2.2 m above the ground, and looks along Z. */
export const CAMERA: Vector3 = [0, 2.2, 0];

const GREY: Vector3 = [0.62, 0.6, 0.58];
const BALL = { centre: [-1.3, 0.9, 6.5], radius: 0.9, colour: [0.42, 0.26, 0.16] } as const;
const BOXES: readonly Box[] = [
  { low: [2, 0, 16], high: [5, 3, 19] },
  { low: [-16, 0, 60], high: [-6, 10, 70] },
  { low: [20, 0, 220], high: [55, 35, 255] },
];
const GROUND: Pick<Hit, "normal" | "colour"> = { normal: [0, 1, 0], colour: [0.5, 0.42, 0.32] };

/** A ray that starts on a surface must not meet this surface again. So nearer hits do not count. */
const NEAREST = 1e-3;
/** Under this, a ray goes along the sides of a box, and never crosses them. */
const PARALLEL = 1e-9;
/** The least slope with which a ray goes down to the ground. */
const GOES_DOWN = -1e-6;

/** The point at some distance on a ray. */
export function pointAlong(start: Vector3, direction: Vector3, distance: number): Vector3 {
  return mapVector(start, (value, axis) => value + direction[axis] * distance);
}

/** What a ray meets first. Null: it goes to the sky. */
export function nearestHit(start: Vector3, direction: Vector3): Hit | null {
  let nearest = ballHit(start, direction);
  for (const box of BOXES) {
    nearest = nearerOf(nearest, boxHit(start, direction, box));
  }
  return nearerOf(nearest, groundHit(start, direction));
}

function nearerOf(first: Hit | null, second: Hit | null): Hit | null {
  if (first === null || second === null) {
    return first ?? second;
  }
  return second.distance < first.distance ? second : first;
}

function ballHit(start: Vector3, direction: Vector3): Hit | null {
  const fromCentre = stepBetween(BALL.centre, start);
  const along = dotProduct(fromCentre, direction);
  const outside = dotProduct(fromCentre, fromCentre) - BALL.radius * BALL.radius;
  const crossing = along * along - outside;
  if (crossing < 0) {
    return null;
  }
  const distance = -along - Math.sqrt(crossing);
  if (distance <= NEAREST) {
    return null;
  }
  const point = pointAlong(start, direction, distance);
  return { distance, normal: mapVector(point, (value, axis) => (value - BALL.centre[axis]) / BALL.radius), colour: BALL.colour };
}

/** A ray is in a box once it has crossed one side on each of the three axes, and has not left it on another axis. */
function boxHit(start: Vector3, direction: Vector3, { low, high }: Box): Hit | null {
  let entered = -Infinity;
  let left = Infinity;
  let side: AxisIndex = 0;
  for (const axis of AXIS_INDEXES) {
    if (Math.abs(direction[axis]) < PARALLEL) {
      if (start[axis] < low[axis] || start[axis] > high[axis]) {
        return null;
      }
      continue;
    }
    const toLow = (low[axis] - start[axis]) / direction[axis];
    const toHigh = (high[axis] - start[axis]) / direction[axis];
    if (Math.min(toLow, toHigh) > entered) {
      entered = Math.min(toLow, toHigh);
      side = axis;
    }
    left = Math.min(left, Math.max(toLow, toHigh));
  }
  if (entered > left || entered <= NEAREST) {
    return null;
  }
  const facing = direction[side] > 0 ? -1 : 1;
  return { distance: entered, normal: vectorFrom((axis) => (axis === side ? facing : 0)), colour: GREY };
}

function groundHit(start: Vector3, direction: Vector3): Hit | null {
  if (direction[1] >= GOES_DOWN) {
    return null;
  }
  const distance = -start[1] / direction[1];
  return distance > NEAREST ? { distance, ...GROUND } : null;
}
