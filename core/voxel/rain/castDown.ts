/**
 * Where a drop meets the ground.
 */

import { type Affine, applyAffine } from "../../geometry/affine.ts";
import type { Box } from "../../geometry/box.ts";
import { type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import { sampleMetres } from "../distances.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

/** The place where a drop meets the ground, and the direction of the ground there. Both are in the frame of the map. */
export interface Hit {
  readonly point: Vector3;
  readonly normal: Vector3;
}

/** Gives the distance between a point of the map and the ground: less than 0 inside. */
export type GroundDistance = (point: Vector3) => number;

/** The ground is all the materials of the piece together. */
export function distanceToGround({ grid, cellsByMaterial }: VoxelPiece, toPiece: Affine): GroundDistance {
  const materials = [...cellsByMaterial.values()];
  return (point) => {
    const local = applyAffine(toPiece, point);
    let nearest = Infinity;
    for (const cells of materials) {
      nearest = Math.min(nearest, sampleMetres(grid, cells, local));
    }
    return nearest;
  };
}

/** The drop falls by steps of this length, in metres. */
const STEP = 0.25;

/**
 * Lets a drop fall from `from`, for `length` metres. Gives null when it meets nothing, or starts inside the ground.
 *
 * `box` is where the ground is. The drop skips the air above it. It still falls by the same steps, so it meets the
 * ground at the same point. Without a box, it falls through all the air.
 */
export function castDown(distanceAt: GroundDistance, from: Vector3, length: number, box: Box | null): Hit | null {
  const fall = box === null ? { start: 0, end: length } : fallInBox(from, length, box);
  if (fall === null) {
    return null;
  }
  const pointAt = (travelled: number): Vector3 => [from[0], from[1] - travelled, from[2]];
  let previous = distanceAt(pointAt(fall.start));
  if (previous < 0) {
    return null;
  }
  for (let travelled = fall.start + STEP; travelled <= fall.end; travelled += STEP) {
    const distance = distanceAt(pointAt(travelled));
    if (distance < 0) {
      // The surface is between the last two points, nearer to the one with the smaller distance.
      const part = previous / (previous - distance);
      const point: Vector3 = [from[0], from[1] - travelled + STEP * (1 - part), from[2]];
      return { point, normal: normalAt(distanceAt, point) };
    }
    previous = distance;
  }
  return null;
}

/** The part of the fall that is inside the box. Null when the drop falls beside it. */
function fallInBox([x, y, z]: Vector3, length: number, { low, high }: Box): { readonly start: number; readonly end: number } | null {
  if (x < low[0] || x > high[0] || z < low[2] || z > high[2] || y < low[1]) {
    return null;
  }
  // The ground is found between two steps, so the fall starts one step above the box and ends one step below it.
  return { start: Math.max(0, Math.floor((y - high[1]) / STEP) - 1) * STEP, end: Math.min(length, y - low[1] + STEP) };
}

/** The distance between the two points that are compared to find the slope, in metres. */
const SLOPE_STEP = 0.25;

/** The direction in which the distance to the ground grows. */
function normalAt(distanceAt: GroundDistance, point: Vector3): Vector3 {
  const slope = vectorFrom((axis) => {
    const ahead = vectorFrom((other) => point[other] + (other === axis ? SLOPE_STEP : 0));
    const behind = vectorFrom((other) => point[other] - (other === axis ? SLOPE_STEP : 0));
    return distanceAt(ahead) - distanceAt(behind);
  });
  const length = Math.hypot(...slope);
  return length > 0 ? vectorFrom((axis) => slope[axis] / length) : [0, 1, 0];
}
