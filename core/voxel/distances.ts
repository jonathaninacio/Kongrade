/**
 * The distances of a material, in metres.
 *
 * A cell says how far its sample is from the surface of the material: less than 0 inside, more than 0 outside. Farther
 * than one cell, it only says that the sample is full or empty.
 */

import { EMPTY_CELL, FULL_CELL, type VoxelCells } from "../formats/vgeob.ts";
import type { Vector3 } from "../geometry/vector3.ts";
import { cellCountOf, type VoxelGrid } from "./voxelGrid.ts";

/** What the value of a cell is divided by, to have its distance in cells. */
const CELL_STEPS = 127;

/** Whether the sample of a cell is inside its material. */
export function isInside(cell: number): boolean {
  return cell === FULL_CELL || (cell < 0 && cell !== EMPTY_CELL);
}

/** The distance that a cell says. A full or an empty cell counts as one cell away from the surface. */
export function metresOf(value: number, cellSize: number): number {
  return value === FULL_CELL ? -cellSize : value === EMPTY_CELL ? cellSize : (value / CELL_STEPS) * cellSize;
}

/**
 * The distance that a cell says, to be written again. A full or an empty cell counts as two cells away. At one cell, it
 * would be written as a cell close to the surface.
 */
function storedMetresOf(value: number, cellSize: number): number {
  return value === FULL_CELL ? -2 * cellSize : value === EMPTY_CELL ? 2 * cellSize : (value / CELL_STEPS) * cellSize;
}

/** The distances of a material at every sample, to be written again. Without cells, the material is nowhere. */
export function storedDistances(grid: VoxelGrid, cells: VoxelCells | undefined): Float64Array {
  const { cellSize } = grid;
  const distances = new Float64Array(cellCountOf(grid));
  for (let index = 0; index < distances.length; index++) {
    distances[index] = storedMetresOf(cells?.[index] ?? EMPTY_CELL, cellSize);
  }
  return distances;
}

/** Joins the shape of `others` to the shape of `distances`. A sample keeps the distance of the nearest shape. */
export function joinShape(distances: Float64Array, others: Float64Array): void {
  for (let index = 0; index < distances.length; index++) {
    distances[index] = Math.min(distances[index] ?? Infinity, others[index] ?? Infinity);
  }
}

/** Takes the shape of `others` away from the shape of `distances`. */
export function cutShape(distances: Float64Array, others: Float64Array): void {
  for (let index = 0; index < distances.length; index++) {
    distances[index] = Math.max(distances[index] ?? Infinity, -(others[index] ?? Infinity));
  }
}

/** The distances to all these materials together, as if they were one. */
export function joinedDistances(grid: VoxelGrid, materials: Iterable<VoxelCells>): Float64Array {
  const { cellSize } = grid;
  const joined = new Float64Array(cellCountOf(grid)).fill(Infinity);
  for (const cells of materials) {
    for (let index = 0; index < joined.length; index++) {
      joined[index] = Math.min(joined[index] ?? Infinity, storedMetresOf(cells[index] ?? EMPTY_CELL, cellSize));
    }
  }
  return joined;
}

/** The distance of a material at any point of the piece. It is worked out from the eight samples around the point. */
export function sampleMetres({ size, origin, cellSize }: VoxelGrid, cells: VoxelCells, point: Vector3): number {
  const [sizeX, sizeY, sizeZ] = size;
  const fx = (point[0] - origin[0]) / cellSize;
  const fy = (point[1] - origin[1]) / cellSize;
  const fz = (point[2] - origin[2]) / cellSize;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const z0 = Math.floor(fz);
  if (x0 < 0 || y0 < 0 || z0 < 0 || x0 + 1 >= sizeX || y0 + 1 >= sizeY || z0 + 1 >= sizeZ) {
    return cellSize;
  }
  const tx = fx - x0;
  const ty = fy - y0;
  const tz = fz - z0;
  let sum = 0;
  for (let dz = 0; dz < 2; dz++) {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const weight = (dx === 1 ? tx : 1 - tx) * (dy === 1 ? ty : 1 - ty) * (dz === 1 ? tz : 1 - tz);
        const value = cells[x0 + dx + sizeX * (y0 + dy + sizeY * (z0 + dz))] ?? EMPTY_CELL;
        sum += weight * metresOf(value, cellSize);
      }
    }
  }
  return sum;
}
