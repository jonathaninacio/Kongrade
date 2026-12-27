/**
 * How the picture of a character's pose sees its skeleton: from a side that the user chooses, and a little from above.
 */

import { DEGREES } from "../../../core/geometry/angles.ts";
import type { NpcPoseBone } from "../gameModels/npcPoseData.ts";

/** How far from above the skeleton is seen, in radians. */
export const POSE_PITCH = 12 * DEGREES;

/** A bone in the picture. Its `y` goes down, and its `depth` grows towards the eye. */
export interface ProjectedBone {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

/** `yaw` is how far the skeleton is turned around the vertical, in radians. */
export function projectBones(bones: readonly NpcPoseBone[], yaw: number): ProjectedBone[] {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(POSE_PITCH);
  const sinPitch = Math.sin(POSE_PITCH);
  return bones.map(({ position: [x, y, z] }) => {
    const sideX = x * cosYaw - z * sinYaw;
    const sideZ = x * sinYaw + z * cosYaw;
    return { x: sideX, y: -(y * cosPitch - sideZ * sinPitch), depth: y * sinPitch + sideZ * cosPitch };
  });
}
