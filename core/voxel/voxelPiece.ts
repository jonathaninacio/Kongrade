/**
 * A voxel piece in the memory: its grid, and its cells material by material.
 */

import type { VoxelCells } from "../formats/vgeob.ts";
import { isInside } from "./distances.ts";
import type { VoxelGrid } from "./voxelGrid.ts";

export interface VoxelPiece {
  readonly grid: VoxelGrid;
  /** The key is the place of the material in the palette of the map, such as "Rock_Type_00". */
  readonly cellsByMaterial: ReadonlyMap<string, VoxelCells>;
}

/** Whether a piece has no ground at all. */
export function holdsNothing({ cellsByMaterial }: VoxelPiece): boolean {
  return ![...cellsByMaterial.values()].some((cells) => cells.some(isInside));
}
