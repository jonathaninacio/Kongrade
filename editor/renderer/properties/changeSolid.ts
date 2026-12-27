/**
 * How the Properties change a Write, Erase or Dig block.
 */

import { type VoxelSolid, voxelSolidOf, withVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";

/** Changes some settings of a block. A setting that becomes `undefined` is taken away. */
export function changeSolid(placement: ModPlacement, change: Partial<VoxelSolid>): void {
  changeMod((mod) => withVoxelSolid(mod, placement.id, { ...voxelSolidOf(placement), ...change }));
}
