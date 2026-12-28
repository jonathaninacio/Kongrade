/**
 * Finds where Donkey Kong stands when the mouse points at something: on a roof, on a step, on the floor, or at the foot
 * of a wall.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";

/** A point of a surface, and the direction that the surface faces there. The direction has the length 1. */
export interface SurfacePoint {
  readonly point: Vector3;
  readonly normal: Vector3;
}

/** A surface that faces up at least this much is walked on. 1 is flat ground, and 0 is a wall. It is about 53°. */
const WALKABLE = 0.6;
/** How far from a wall he stands, in metres, so that his arms do not go into it. */
const ROOM_FOR_ARMS = 1.7;
/** The height where the floor of the view is. */
const FLOOR = 0;

/**
 * `aimed` is what the mouse points at. `groundUnder` gives the height of the first surface under a point, or null when
 * there is only the floor.
 */
export function standingPlace({ point, normal }: SurfacePoint, groundUnder: (from: Vector3) => number | null): Vector3 {
  if (normal[1] >= WALKABLE) {
    return point;
  }
  // Under a ceiling, the surface has no side to go to: he stands under the point.
  const sideways = Math.hypot(normal[0], normal[2]);
  const step = sideways === 0 ? 0 : ROOM_FOR_ARMS / sideways;
  const beside: Vector3 = [point[0] + normal[0] * step, point[1], point[2] + normal[2] * step];
  return [beside[0], groundUnder(beside) ?? FLOOR, beside[2]];
}

/** The turn around the vertical, in radians, that makes him face the camera. */
export function turnToward(from: Vector3, camera: Vector3): number {
  return Math.atan2(camera[0] - from[0], camera[2] - from[2]);
}
