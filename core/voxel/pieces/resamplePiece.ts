/**
 * Makes a voxel piece again with another size of cells. Larger cells make a much lighter piece.
 */

import { cellsFromSignedDistance, DISTANCE_STEPS, EMPTY_CELL, FULL_CELL, type VoxelCells } from "../../formats/vgeob.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { isInside } from "../distances.ts";
import { cellCountOf, checkGridSize, isInGrid, makeGridAround, sampleIndex, sampleOfIndex, samplePosition, type VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

export function resamplePiece(piece: VoxelPiece, cellSize: number): VoxelPiece {
  const { grid: before, cellsByMaterial } = piece;
  if (cellSize === before.cellSize) {
    return piece;
  }
  const grid = makeGridAround({ low: before.aabbMin, high: before.aabbMax }, cellSize);
  checkGridSize(grid, cellsByMaterial.size);
  return { grid, cellsByMaterial: new Map([...cellsByMaterial].map(([material, cells]) => [material, resampleCells(cells, before, grid)])) };
}

function resampleCells(cells: VoxelCells, before: VoxelGrid, grid: VoxelGrid): VoxelCells {
  // A sample that is far from the surface is two cells away from it. So it becomes full or empty.
  const distances = new Float64Array(cellCountOf(grid)).fill(2 * grid.cellSize);
  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index] ?? EMPTY_CELL;
    if (cell !== FULL_CELL && cell !== EMPTY_CELL) {
      const toSurface = Math.abs(cell / DISTANCE_STEPS) * before.cellSize;
      measureAround(distances, grid, samplePosition(before, ...sampleOfIndex(before, index)), toSurface, grid.cellSize + before.cellSize);
    }
  }
  setInside(distances, grid, cells, before);
  return cellsFromSignedDistance(distances, grid.cellSize);
}

/**
 * Measures the new samples that are near an old one. The surface is at most as far as the way to the old sample, then
 * from there to the surface. `toSurface` is the distance of the old sample, and `reach` is how far the new samples are
 * looked for.
 */
function measureAround(distances: Float64Array, grid: VoxelGrid, point: Vector3, toSurface: number, reach: number): void {
  const { origin, cellSize, size } = grid;
  const first = mapVector(point, (value, axis) => Math.max(0, Math.ceil((value - reach - origin[axis]) / cellSize)));
  const last = mapVector(point, (value, axis) => Math.min(size[axis] - 1, Math.floor((value + reach - origin[axis]) / cellSize)));
  for (let z = first[2]; z <= last[2]; z++) {
    for (let y = first[1]; y <= last[1]; y++) {
      for (let x = first[0]; x <= last[0]; x++) {
        const sample = samplePosition(grid, x, y, z);
        const distance = Math.hypot(sample[0] - point[0], sample[1] - point[1], sample[2] - point[2]) + toSurface;
        const index = sampleIndex(grid, x, y, z);
        distances[index] = Math.min(distances[index] ?? Infinity, distance);
      }
    }
  }
}

/** Makes the distance of a new sample less than 0 when the nearest old sample is inside the ground. */
function setInside(distances: Float64Array, grid: VoxelGrid, cells: VoxelCells, before: VoxelGrid): void {
  for (let index = 0; index < distances.length; index++) {
    const sample = samplePosition(grid, ...sampleOfIndex(grid, index));
    const nearest = mapVector(sample, (value, axis) => Math.round((value - before.origin[axis]) / before.cellSize));
    if (isInGrid(before, ...nearest) && isInside(cells[sampleIndex(before, ...nearest)] ?? EMPTY_CELL)) {
      distances[index] = -(distances[index] ?? 0);
    }
  }
}
