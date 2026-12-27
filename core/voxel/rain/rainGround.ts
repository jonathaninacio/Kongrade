/**
 * The place of a piece in the map, for the rains that fall on it. The drops fall in the frame of the map, and the cells
 * are in the frame of the piece.
 */

import type { VoxelCells } from "../../formats/vgeob.ts";
import { type Affine, affineOf, applyAffine, invertAffine, type Placement } from "../../geometry/affine.ts";
import { type Box, boxAround, cornersOf, grownBox } from "../../geometry/box.ts";
import { mapVector } from "../../geometry/vector3.ts";
import type { VoxelGrid } from "../voxelGrid.ts";

/** The cells of each material of a piece. */
export type MaterialCells = ReadonlyMap<string, VoxelCells>;

export interface RainGround {
  readonly grid: VoxelGrid;
  readonly placement: Placement;
  /** Turns a point of the piece into a point of the map. */
  readonly toMap: Affine;
  /** Turns a point of the map into a point of the piece. */
  readonly toPiece: Affine;
  /** The smallest stretch of the piece on an axis. */
  readonly smallestScale: number;
  /**
   * The place of the piece in the map. A drop outside it meets nothing. Null makes the drops fall through the air too.
   */
  readonly box: Box | null;
}

/** With `skipsAir`, the drops start just above the piece. The result is the same, and it is much faster. */
export function groundOf(grid: VoxelGrid, placement: Placement, skipsAir: boolean): RainGround {
  const toMap = affineOf(placement);
  return {
    grid,
    placement,
    toMap,
    toPiece: invertAffine(toMap),
    smallestScale: Math.min(...placement.scale.map(Math.abs)) || 1,
    box: skipsAir ? mapBoxOf(grid, toMap) : null,
  };
}

/** The box is a little larger than the piece, because the calculations round the numbers. */
const BOX_MARGIN = 0.01;

/** The box of the map that has all the samples of a piece. */
function mapBoxOf({ origin, size, cellSize }: VoxelGrid, toMap: Affine): Box {
  const high = mapVector(origin, (value, axis) => value + size[axis] * cellSize);
  return grownBox(boxAround(cornersOf({ low: origin, high }).map((corner) => applyAffine(toMap, corner))), BOX_MARGIN);
}

/** The farthest distance that counts, in metres. */
const FARTHEST = 1000;

/**
 * A distance of the map, in metres of the piece.
 *
 * ⚠️ When the piece is not stretched the same on each axis, no exact distance exists. The smallest stretch gives the
 * largest one. A smaller distance would leave the old material just under the new one, and it would show through.
 */
export function pieceMetres({ smallestScale }: RainGround, mapMetres: number): number {
  return Math.max(-FARTHEST, Math.min(FARTHEST, mapMetres / smallestScale));
}
