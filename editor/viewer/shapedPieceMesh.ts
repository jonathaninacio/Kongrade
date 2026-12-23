/**
 * A piece made in memory (a derived piece of Create's terrain preview, an imported model), meshed as a game piece is:
 * each material's cells go through the same .vgeob reading, with at most `maxSamples` samples each. Apart from
 * editor/viewer/pieceMesh.ts (which reads the game's files) so that the window can use it too (the Import environment).
 */

import { encodeVgeob } from "../../core/formats/vgeob.ts";
import type { ShapedPiece } from "../../core/voxel/shapes.ts";
import { buildSurfaceNet, reduceVgeob, reductionFor } from "../../core/voxel/voxelMesh.ts";
import type { PieceMeshData } from "./sceneData.ts";

/** The most samples a material of a piece is meshed with (bigger pieces are read on a coarser grid). */
export const SHAPED_MESH_MAX_SAMPLES = 1_500_000;

export function buildShapedPieceMesh(geometry: string, piece: ShapedPiece, maxSamples = SHAPED_MESH_MAX_SAMPLES): PieceMeshData {
  const { grid } = piece;
  const reduction = reductionFor(grid.size, maxSamples);
  return {
    geometry,
    materials: [...piece.cellsByMaterial].map(([name, cells]) => {
      const mesh = buildSurfaceNet(reduceVgeob(encodeVgeob(cells), grid.size, grid.origin, grid.cellSize, reduction));
      return { name, positions: mesh.positions, indices: mesh.indices };
    }),
    reduction,
    problem: null,
  };
}
