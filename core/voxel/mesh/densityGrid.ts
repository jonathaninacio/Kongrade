/**
 * How full the ground is, at the points of a grid. The surface of the ground is drawn from this grid (see
 * `surfaceNet.ts`).
 */

import type { Box } from "../../geometry/box.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";

export interface DensityGrid {
  /** How many samples there are along X, Y and Z. */
  readonly size: Vector3;
  /** From 0 (empty) to 1 (full). X goes first, then Y, then Z. */
  readonly values: Float32Array;
  /** Where the first sample is. */
  readonly origin: Vector3;
  /** The distance between two samples. */
  readonly step: number;
}

/** The box that has all the samples of a grid. */
export function gridBox({ size, origin, step }: DensityGrid): Box {
  return { low: origin, high: mapVector(size, (count, axis) => origin[axis] + (count - 1) * step) };
}

/** The surface is where the ground is half full. */
export const SURFACE_LEVEL = 0.5;

/**
 * A grid with too many cells is made smaller: `k` × `k` × `k` cells become one. This gives the smallest `k` that leaves
 * at most `maxSamples` samples.
 */
export function reductionFor(gridSize: Vector3, maxSamples: number): number {
  const cells = gridSize[0] * gridSize[1] * gridSize[2];
  return Math.max(1, Math.ceil(Math.cbrt(cells / maxSamples)));
}
