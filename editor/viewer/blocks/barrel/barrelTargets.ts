/**
 * The elements that a barrel can shoot to, and where the player lands on them.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { distanceToSolid, solidBounds } from "../../../../core/voxel/solids/solidDistance.ts";
import type { Solid } from "../../../../core/voxel/solids/solidTypes.ts";
import { solidOfBlock, solidOfBlockSolid } from "../../bake/blockSolids.ts";
import { isModelPlacement, modelsOf } from "../../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { isWriteBlock } from "../voxelSolid.ts";

/** The step of the search for the top of a block, in metres. */
const TOP_STEP = 0.05;

/**
 * True for a Write block, a model and a copy of something of the game. The other blocks are invisible, so nobody can
 * land on them.
 */
export function canLandOn(placement: ModPlacement): boolean {
  return isWriteBlock(placement) || isModelPlacement(placement) || !placement.assetKey.startsWith("builtin:");
}

/**
 * The top of a Write block, above its middle. Null when the element is something else, or when the mod does not have
 * its model any more.
 */
export function topOfBlock(document: ModDocument, block: ModPlacement): Vector3 | null {
  const shape = isWriteBlock(block) ? solidOfBlock(block, [0, 0, 0], modelsOf(document)) : null;
  return shape === null ? null : topOfSolid(solidOfBlockSolid(shape));
}

/**
 * Goes down from the top of the box of the solid until it touches the solid. For a model or for a hole in the middle,
 * it is the top of the box.
 */
function topOfSolid(solid: Solid): Vector3 {
  const { low, high } = solidBounds(solid);
  const [x, z] = [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2];
  if (solid.form !== "model") {
    for (let y = high[1]; y > low[1]; y -= TOP_STEP) {
      if (distanceToSolid([x, y, z], solid) <= 0) {
        return [x, y, z];
      }
    }
  }
  return [x, high[1], z];
}
