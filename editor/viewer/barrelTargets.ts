/**
 * What a Barrel can shoot to besides a place and another barrel: the elements DK can land on, and where on top of one he
 * lands ("DK lands on top of it").
 */

import { solidBounds, distanceToSolid } from "../../core/voxel/solids.ts";
import { isModelPlacement, isVoxelSolid, modelsOf, voxelSolidOf, type ModDocument, type ModPlacement, type Vec3 } from "./modDocument.ts";
import { solidOfBlock, solidOfBlockSolid } from "./terrainPreview.ts";

/** The step a block's top is looked for by, going down, in metres. */
const TOP_STEP = 0.05;

/** An element DK can land on: a copy of the game's, an imported model, a Write block (never a zone, a script, a camera…). */
export function canLandOn(placement: ModPlacement): boolean {
  if (isVoxelSolid(placement)) {
    return voxelSolidOf(placement).effect === "write";
  }
  return isModelPlacement(placement) || !placement.assetKey.startsWith("builtin:");
}

/** The top of a Write block over its middle, in the mod's frame (null: not one, or its model is gone). */
export function topOfBlock(document: ModDocument, block: ModPlacement): Vec3 | null {
  const given = isVoxelSolid(block) && voxelSolidOf(block).effect === "write" ? solidOfBlock(block, [0, 0, 0], modelsOf(document)) : null;
  if (given === null) {
    return null;
  }
  const solid = solidOfBlockSolid(given);
  const { minimum, maximum } = solidBounds(solid);
  const [x, z] = [(minimum[0] + maximum[0]) / 2, (minimum[2] + maximum[2]) / 2];
  if (solid.form !== "model") {
    for (let y = maximum[1]; y > minimum[1]; y -= TOP_STEP) {
      if (distanceToSolid([x, y, z], solid) <= 0) {
        return [x, y, z];
      }
    }
  }
  // A ring's hole, or a model (measured on a grid only): the top of its box.
  return [x, maximum[1], z];
}
