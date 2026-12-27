/**
 * The grid of a voxel piece. A grid is a box filled with samples, one at each corner of its cells.
 *
 * The game places the samples from the centre of the box. The size of a grid is always odd, so one sample is exactly at
 * the centre. ⚠️ With an even size, the game draws the piece half a cell too low, and the objects on it seem to float.
 *
 * The grids made here have a whole and even number of cells, and two more cells on each side of the box.
 */

import type { Box } from "../geometry/box.ts";
import { mapVector, type Vector3 } from "../geometry/vector3.ts";

/** The cells before the box. */
const MARGIN_CELLS_BEFORE = 2;
/** The samples more than the cells of the box: two cells on each side, and the sample that ends the last cell. */
const EXTRA_SAMPLES = 5;

export interface VoxelGrid {
  readonly cellSize: number;
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
  /** How many samples there are along X, Y and Z. */
  readonly size: Vector3;
  /** Where the first sample is. */
  readonly origin: Vector3;
}

/** Where the game puts the first sample of a grid. */
export function gameOrigin(aabbMin: Vector3, aabbMax: Vector3, size: Vector3, cellSize: number): Vector3 {
  return mapVector(size, (count, axis) => (aabbMin[axis] + aabbMax[axis]) / 2 - Math.floor(count / 2) * cellSize);
}

/** The smallest grid that has a box. The box of the grid starts and ends on whole cells. */
export function makeGridAround(box: Box, cellSize: number): VoxelGrid {
  const aabbMin = mapVector(box.low, (value) => Math.floor(value / cellSize) * cellSize);
  const cells = mapVector(box.high, (value, axis) => {
    const needed = Math.max(1, Math.ceil(value / cellSize) - Math.floor(box.low[axis] / cellSize));
    return needed + (needed % 2);
  });
  const aabbMax = mapVector(aabbMin, (low, axis) => (Math.round(low / cellSize) + cells[axis]) * cellSize);
  const size = mapVector(cells, (count) => count + EXTRA_SAMPLES);
  const origin = mapVector(aabbMin, (low) => low - MARGIN_CELLS_BEFORE * cellSize);
  return { cellSize, aabbMin, aabbMax, size, origin };
}

export function cellCountOf(grid: VoxelGrid): number {
  return grid.size[0] * grid.size[1] * grid.size[2];
}

/** The most samples that a grid can have. The largest pieces of the game have about as many. */
export const GRID_SAMPLES_MAX = 40_000_000;
/** The most samples for all the materials of a piece together. Each material has a list of its own in the memory. */
const MATERIAL_SAMPLES_MAX = 160_000_000;

/** Refuses a grid that would fill the memory of the computer. */
export function checkGridSize(grid: VoxelGrid, materials = 1): void {
  const count = cellCountOf(grid);
  if (!Number.isFinite(count) || count > GRID_SAMPLES_MAX || count * materials > MATERIAL_SAMPLES_MAX) {
    throw new Error(
      `A piece's grid would have ${count} samples (${grid.size.join("×")}${materials > 1 ? `, ${materials} materials` : ""}), ` +
        `${Math.min(GRID_SAMPLES_MAX, Math.floor(MATERIAL_SAMPLES_MAX / materials))} at most: make the cells larger or the piece smaller.`,
    );
  }
}

/** The place of a sample in the lists of cells: X goes first, then Y, then Z. */
export function sampleIndex({ size }: VoxelGrid, x: number, y: number, z: number): number {
  return x + size[0] * (y + size[1] * z);
}

/** The numbers of the sample at this place of the lists, along X, Y and Z. */
export function sampleOfIndex({ size }: VoxelGrid, index: number): Vector3 {
  return [index % size[0], Math.floor(index / size[0]) % size[1], Math.floor(index / (size[0] * size[1]))];
}

export function isInGrid({ size }: VoxelGrid, x: number, y: number, z: number): boolean {
  return x >= 0 && y >= 0 && z >= 0 && x < size[0] && y < size[1] && z < size[2];
}

/** The place of a sample, in the frame of the piece. */
export function samplePosition(grid: VoxelGrid, x: number, y: number, z: number): Vector3 {
  return [
    grid.origin[0] + x * grid.cellSize,
    grid.origin[1] + y * grid.cellSize,
    grid.origin[2] + z * grid.cellSize,
  ];
}

/** The samples from `first` to `last`, both included. */
export interface SampleRange {
  readonly first: Vector3;
  readonly last: Vector3;
}

/** The samples of the grid that surround a box of the piece. */
export function samplesAround({ origin, cellSize, size }: VoxelGrid, { low, high }: Box): SampleRange {
  return {
    first: mapVector(low, (value, axis) => Math.max(0, Math.floor((value - origin[axis]) / cellSize))),
    last: mapVector(high, (value, axis) => Math.min(size[axis] - 1, Math.ceil((value - origin[axis]) / cellSize))),
  };
}

/** Calls `visit` for each sample that can be less than one cell away from a box of the piece. */
export function forEachSampleNear(grid: VoxelGrid, { low, high }: Box, visit: (index: number, point: Vector3) => void): void {
  const { origin, cellSize, size } = grid;
  const first = mapVector(low, (value, axis) => Math.max(0, Math.floor((value - cellSize - origin[axis]) / cellSize) - 1));
  const last = mapVector(high, (value, axis) => Math.min(size[axis] - 1, Math.ceil((value + cellSize - origin[axis]) / cellSize) + 1));
  for (let z = first[2]; z <= last[2]; z++) {
    for (let y = first[1]; y <= last[1]; y++) {
      for (let x = first[0]; x <= last[0]; x++) {
        visit(sampleIndex(grid, x, y, z), samplePosition(grid, x, y, z));
      }
    }
  }
}

/** A step from a sample to another one near it. */
export interface NearStep {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The square of its length, in cells. */
  readonly squaredLength: number;
}

/**
 * The steps to all the samples up to `reach` cells away on each axis, the sample itself included. The shortest come
 * first.
 */
export function stepsAround(reach: number): NearStep[] {
  const axis = Array.from({ length: 2 * reach + 1 }, (_, index) => index - reach);
  const steps = axis.flatMap((z) => axis.flatMap((y) => axis.map((x) => ({ x, y, z, squaredLength: x * x + y * y + z * z }))));
  return steps.sort((a, b) => a.squaredLength - b.squaredLength);
}
