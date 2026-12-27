/**
 * How finely the 3D view draws the ground.
 *
 * A step is the most cells that the grid of a piece keeps, in millions, for each of its materials. A larger grid is
 * averaged in blocks of cells, and its small details melt.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { reductionFor } from "../../../core/voxel/mesh/densityGrid.ts";

/** From the lightest to the finest. "full" keeps all the cells. */
export const TERRAIN_DETAILS = ["0.5", "1", "1.5", "2.5", "4", "8", "16", "full"] as const;
export type TerrainDetail = (typeof TERRAIN_DETAILS)[number];

const MILLION = 1_000_000;
/**
 * The preview of the setting stands for a large piece of the game: it has this many cells on each side, so 30 million.
 */
const LARGE_PIECE: Vector3 = [310, 310, 310];

export function maxSamplesOf(detail: TerrainDetail): number {
  return detail === "full" ? Infinity : Number(detail) * MILLION;
}

/** How many cells, on each side, become one in a large piece. It is 1 when the piece keeps them all. */
export function previewReductionOf(detail: TerrainDetail): number {
  return reductionFor(LARGE_PIECE, maxSamplesOf(detail));
}
