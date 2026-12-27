/**
 * What the pictures, the facts and the window of the materials read from the game.
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { MaterialFiles } from "../../viewer/materials/materialDescription.ts";

export interface MaterialSource extends MaterialFiles {
  /** All the palettes of the game, by their names. */
  palettes(): Promise<VoxelMaterialPresets>;
  /** The materials that DK eats when he breaks them. */
  edible(): Promise<readonly string[]>;
}
