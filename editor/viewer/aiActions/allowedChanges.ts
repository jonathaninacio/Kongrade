/**
 * What the user can do to an element with the tools of Create: move, rotate, scale and delete it.
 */

import { isBarrel } from "../blocks/barrel/barrelBlock.ts";
import { isCamera } from "../blocks/cameras/cameraBlock.ts";
import { isMovingCamera, showsIntroView } from "../blocks/cameras/movingCameras.ts";
import { isRecyclePair } from "../blocks/recycleVoxel.ts";
import { isRegion } from "../blocks/region/regionBlock.ts";
import { isFixedPlacement, isReturnCannon } from "../blocks/sublayer/sublayerParts.ts";
import { tunnelOfPlacement } from "../blocks/sublayer/tunnels.ts";
import { isWaterBlock } from "../blocks/waterBlock.ts";
import type { ModPlacement } from "../document/modDocument.ts";

export type AllowedChanges = {
  readonly move: boolean;
  /** "vertical": around the vertical only. */
  readonly rotate: "all" | "vertical" | "no";
  readonly scale: boolean;
  readonly delete: boolean;
};

const EVERYTHING: AllowedChanges = { move: true, rotate: "all", scale: true, delete: true };

export function allowedChanges(placement: ModPlacement): AllowedChanges {
  if (isRegion(placement)) {
    return { ...EVERYTHING, rotate: "no" };
  }
  if (tunnelOfPlacement(placement) !== null || isReturnCannon(placement)) {
    return { ...EVERYTHING, rotate: "vertical", scale: false };
  }
  if (isBarrel(placement) || isCamera(placement)) {
    // They look at their target by themselves.
    return { ...EVERYTHING, rotate: "no", scale: false };
  }
  if (isWaterBlock(placement)) {
    return { ...EVERYTHING, rotate: "vertical" };
  }
  if (isRecyclePair(placement)) {
    // The user moves its two boxes one by one. The AI has no tool for that.
    return { move: false, rotate: "no", scale: false, delete: true };
  }
  if (isFixedPlacement(placement)) {
    return { move: !showsIntroView(placement), rotate: "no", scale: !isMovingCamera(placement), delete: false };
  }
  return EVERYTHING;
}
