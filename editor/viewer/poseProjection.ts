/**
 * How the Pose picture of an NPC (editor/renderer/npcPosePicture.ts) sees its skeleton: turned around the vertical by a
 * yaw, seen a little from above. Kept apart from editor/viewer/npcPose.ts, which reads the game's files, so that the
 * window's code does not take them in.
 */

import type { NpcPoseBone } from "./npcPoseData.ts";

/** The pose's picture is seen a little from above (radians). */
export const POSE_PITCH = (12 * Math.PI) / 180;

/** The bones seen from `yaw` (around the vertical) and the fixed pitch, as points of the picture (y down). */
export function projectBones(bones: readonly NpcPoseBone[], yaw: number): { x: number; y: number; depth: number }[] {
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

