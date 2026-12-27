/** Pieces of voxels and a rain, for the tests of the rains. */

import { cellsFromSignedDistance, EMPTY_CELL, FULL_CELL, type VoxelCells } from "../../core/formats/vgeob.ts";
import { mapVector, type Vector3 } from "../../core/geometry/vector3.ts";
import type { RainfallPaint } from "../../core/voxel/rain/rainfallAreas.ts";
import { cellCountOf, makeGridAround, samplePosition } from "../../core/voxel/voxelGrid.ts";
import type { VoxelPiece } from "../../core/voxel/voxelPiece.ts";

/** A slab of rock of 20 × 6 × 20 m, from −6 to 0 in height. Its cells have 0.5 m. */
export function slab(): VoxelPiece {
  const grid = makeGridAround({ low: [-10, -6, -10], high: [10, 0, 10] }, 0.5);
  const count = cellCountOf(grid);
  const distances = new Float64Array(count);
  const [sizeX, sizeY] = grid.size;
  for (let index = 0; index < count; index++) {
    const x = index % sizeX;
    const y = Math.floor(index / sizeX) % sizeY;
    const z = Math.floor(index / (sizeX * sizeY));
    const [px, py, pz] = samplePosition(grid, x, y, z);
    distances[index] = Math.max(Math.abs(px) - 10, py, -6 - py, Math.abs(pz) - 10);
  }
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", cellsFromSignedDistance(distances, 0.5)]]) };
}

export function isInside(cells: VoxelCells | undefined, index: number): boolean {
  const cell = cells?.[index] ?? EMPTY_CELL;
  return cell === FULL_CELL || (cell !== EMPTY_CELL && cell < 0);
}

/** The number of the sample that is the nearest to a point of the slab. */
export function indexAt(piece: VoxelPiece, point: Vector3): number {
  const { grid } = piece;
  const [x, y, z] = mapVector(point, (value, axis) => Math.round((value - grid.aabbMin[axis]) / grid.cellSize + 2));
  return x + grid.size[0] * (y + grid.size[1] * z);
}

export const RAIN: RainfallPaint = {
  model: "AreaCubeCenter",
  center: [-4, 2, 0],
  rotation: [0, 0, 0],
  scale: [1, 0.5, 1.6], // 10 × 5 × 16 m, x −9..1, y −0.5..4.5
  material: "Grass_Type_00",
  target: "Rock_Type_00",
  shapeWidth: 6,
  shapeHeight: 2.5,
  shapeWidthRandomRange: 1,
  shapeHeightRandomRange: 1,
  interval: 1,
  intervalRandomRange: 1,
  seed: "test",
};

export const IDENTITY = { position: [0, 0, 0] as const, rotation: [0, 0, 0] as const, scale: [1, 1, 1] as const };
