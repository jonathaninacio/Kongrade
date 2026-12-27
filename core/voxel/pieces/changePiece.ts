/**
 * Makes changed copies of a voxel piece: with other materials, or with more room around it.
 */

import { cellsFromSignedDistance, EMPTY_CELL, type VoxelCells } from "../../formats/vgeob.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { joinedDistances } from "../distances.ts";
import { cellCountOf, checkGridSize, sampleIndex, type VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

/**
 * Gives a piece other materials. `materials` says which material becomes which one. Two materials that become the same
 * one are joined.
 */
export function withPieceMaterials({ grid, cellsByMaterial }: VoxelPiece, materials: Readonly<Record<string, string>>): VoxelPiece {
  const groups = Map.groupBy(cellsByMaterial, ([material]) => materials[material] ?? material);
  const joined = [...groups].map(([material, group]): [string, VoxelCells] => {
    const [first, ...others] = group.map(([, cells]) => cells);
    const isAlone = first !== undefined && others.length === 0;
    return [material, isAlone ? first : cellsFromSignedDistance(joinedDistances(grid, group.map(([, cells]) => cells)), grid.cellSize)];
  });
  return { grid, cellsByMaterial: new Map(joined) };
}

/**
 * Adds empty cells on each side of a piece. The coats that a rain leaves on the ground need this room: the game may not
 * draw what goes out of the box of a piece.
 */
export function growPiece(piece: VoxelPiece, cells: number): VoxelPiece {
  if (cells <= 0) {
    return piece;
  }
  const { cellSize, aabbMin, aabbMax, size, origin } = piece.grid;
  const added = (vector: Vector3, amount: number): Vector3 => mapVector(vector, (value) => value + amount);
  const step = cells * cellSize;
  const grid: VoxelGrid = {
    cellSize,
    aabbMin: added(aabbMin, -step),
    aabbMax: added(aabbMax, step),
    size: added(size, 2 * cells),
    origin: added(origin, -step),
  };
  checkGridSize(grid, piece.cellsByMaterial.size);
  return { grid, cellsByMaterial: new Map([...piece.cellsByMaterial].map(([material, before]) => [material, movedCells(before, piece.grid, grid, cells)])) };
}

/** Copies the cells of a grid into a larger one, `offset` cells farther along each axis. */
function movedCells(cells: VoxelCells, from: VoxelGrid, to: VoxelGrid, offset: number): VoxelCells {
  const moved = new Int16Array(cellCountOf(to)).fill(EMPTY_CELL);
  const [sizeX, sizeY, sizeZ] = from.size;
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      const row = sampleIndex(from, 0, y, z);
      moved.set(cells.subarray(row, row + sizeX), sampleIndex(to, offset, y + offset, z + offset));
    }
  }
  return moved;
}
