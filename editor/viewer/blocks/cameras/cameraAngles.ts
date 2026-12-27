/**
 * Where a camera is around the point that it looks at.
 *
 * The game does not keep the place of a camera. It keeps the point, the distance, and two angles in degrees. `angleH`
 * goes around the vertical: 0 is on the side of +Z, and 90 on the side of +X. `angleV` says how high the camera is:
 * above the point when it is positive.
 */

import { DEGREES } from "../../../../core/geometry/angles.ts";
import { stepBetween, type Vector3 } from "../../../../core/geometry/vector3.ts";
import { numberWithin } from "../blockSizes.ts";

export interface CameraAngles {
  readonly angleH: number;
  readonly angleV: number;
}

export type CameraAim = {
  readonly camera: Vector3;
  readonly lookAt: Vector3;
};

/** The nearest and the farthest that a camera can be from its point, in metres. A patch has the same limit. */
export const CAMERA_DISTANCE_LIMITS = [1, 1000] as const;
/** The highest `angleV`. Right above its point, a camera does not know which way is up. */
const STEEPEST_ANGLE = 89;
/** A camera nearer than this to the vertical of its point has no `angleH`, in metres. */
const NO_ANGLE_DISTANCE = 1e-6;

/** Where the camera is. */
export function cameraPlace([x, y, z]: Vector3, { angleH, angleV }: CameraAngles, distance: number): Vector3 {
  const flat = distance * Math.cos(angleV * DEGREES);
  return [x + flat * Math.sin(angleH * DEGREES), y + distance * Math.sin(angleV * DEGREES), z + flat * Math.cos(angleH * DEGREES)];
}

/** The angles and the distance that the game needs, inside its limits. */
export function cameraAngles({ camera, lookAt }: CameraAim): CameraAngles & { readonly distance: number } {
  const [x, y, z] = stepBetween(lookAt, camera);
  const flat = Math.hypot(x, z);
  return {
    angleH: flat < NO_ANGLE_DISTANCE ? 0 : (Math.atan2(x, z) / DEGREES + 360) % 360,
    angleV: numberWithin(Math.atan2(y, flat) / DEGREES, [-STEEPEST_ANGLE, STEEPEST_ANGLE]),
    distance: numberWithin(Math.hypot(flat, y), CAMERA_DISTANCE_LIMITS),
  };
}

/** How far a camera is from its point, and how many degrees it looks down. A negative number means that it looks up. */
export function aimReach({ camera, lookAt }: CameraAim): { readonly distance: number; readonly down: number } {
  const [x, y, z] = stepBetween(lookAt, camera);
  return { distance: Math.hypot(x, y, z), down: Math.atan2(y, Math.hypot(x, z)) / DEGREES };
}
