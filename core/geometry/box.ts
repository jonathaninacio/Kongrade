/**
 * A box with its sides along the axes, given by its lowest and its highest corner.
 */

import { AXIS_INDEXES, type Vector3, vectorFrom } from "./vector3.ts";

export interface Box {
  readonly low: Vector3;
  readonly high: Vector3;
}

const NOWHERE: Box = { low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] };

/** The eight corners of a box. */
export function cornersOf({ low, high }: Box): Vector3[] {
  return [low[2], high[2]].flatMap((z) => [low[1], high[1]].flatMap((y) => [low[0], high[0]].map((x): Vector3 => [x, y, z])));
}

/** The smallest box that has all these points. */
export function boxAround(points: readonly Vector3[]): Box {
  return points.reduce(
    ({ low, high }, point) => ({
      low: vectorFrom((axis) => Math.min(low[axis], point[axis])),
      high: vectorFrom((axis) => Math.max(high[axis], point[axis])),
    }),
    NOWHERE,
  );
}

/** The smallest box that has all these boxes. */
export function boxAroundBoxes(boxes: readonly Box[]): Box {
  return boxAround(boxes.flatMap(({ low, high }) => [low, high]));
}

/** Two boxes that only touch each other overlap too. */
export function boxesOverlap(first: Box, second: Box): boolean {
  return AXIS_INDEXES.every((axis) => first.low[axis] <= second.high[axis] && second.low[axis] <= first.high[axis]);
}

/** The same box, larger by `margin` on every side. */
export function grownBox({ low, high }: Box, margin: number): Box {
  return { low: vectorFrom((axis) => low[axis] - margin), high: vectorFrom((axis) => high[axis] + margin) };
}
