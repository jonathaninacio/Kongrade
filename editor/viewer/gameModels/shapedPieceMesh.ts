/**
 * Makes the triangles of a piece that is only in memory: a piece of the mod, or a model that the user imported.
 *
 * It uses the same steps as a piece of the game, so both look the same. The window uses this file too: it must not read
 * the files of the game.
 */

import { encodeVgeob } from "../../../core/formats/vgeob.ts";
import { reductionFor } from "../../../core/voxel/mesh/densityGrid.ts";
import { reduceVgeob } from "../../../core/voxel/mesh/reduceVgeob.ts";
import { buildSurfaceNet } from "../../../core/voxel/mesh/surfaceNet.ts";
import type { VoxelPiece } from "../../../core/voxel/voxelPiece.ts";
import type { PieceMeshData } from "./modelTypes.ts";

/** The largest number of samples of a material. A piece with more of them loses its smallest details. */
const MOST_SAMPLES = 1_500_000;

export function buildShapedPieceMesh(name: string, { grid, cellsByMaterial }: VoxelPiece, maxSamples = MOST_SAMPLES): PieceMeshData {
  const reduction = reductionFor(grid.size, maxSamples);
  const materials = [...cellsByMaterial].map(([material, cells]) => ({ name: material, ...buildSurfaceNet(reduceVgeob(encodeVgeob(cells), grid, reduction)) }));
  return { geometry: name, materials, reduction, problem: null };
}
