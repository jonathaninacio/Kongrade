/**
 * The grid of a voxel piece: its box, its number of samples on each axis, and where the first sample is.
 *
 * The game places a piece's samples from the CENTRE of its box: sample i is at centre + (i - half) × cellSize, half being
 * the whole part of gridSize / 2 (`gameOrigin`). Every grid of the game has an odd number of samples, so that one of
 * them is at the centre; an even grid is drawn half a cell too low (seen on 2026-12-22: chairs and barrels floated above
 * our ground, 0.6 m for cells of 1.2 m). Ours are made odd: the box is aligned on the cell size and holds an even number
 * of cells, with two cells of margin on each side (gridSize = cells + 5).
 */

export type Vector3 = readonly [number, number, number];

/** Two cells of margin before the box, and the matching count after it, as the game expects. */
const MARGIN_CELLS_BEFORE = 2;
const EXTRA_SAMPLES = 5;

export interface VoxelGrid {
  readonly cellSize: number;
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
  /** Number of samples along X, Y and Z. */
  readonly size: Vector3;
  /** The position of sample (0, 0, 0), where the game puts it (`gameOrigin`). */
  readonly origin: Vector3;
}

type Axis = 0 | 1 | 2;

/** Applies `change` to each of the three coordinates. */
export function mapVector(vector: Vector3, change: (value: number, axis: Axis) => number): Vector3 {
  return [change(vector[0], 0), change(vector[1], 1), change(vector[2], 2)];
}

/** Where the game puts the first sample of a grid: from the centre of its box (see the top of this file). */
export function gameOrigin(aabbMin: Vector3, aabbMax: Vector3, size: Vector3, cellSize: number): Vector3 {
  return mapVector(size, (count, axis) => (aabbMin[axis] + aabbMax[axis]) / 2 - Math.floor(count / 2) * cellSize);
}

/** The smallest grid aligned on `cellSize` that holds the box from `minimum` to `maximum`, with an odd size. */
export function makeGridAround(minimum: Vector3, maximum: Vector3, cellSize: number): VoxelGrid {
  const aabbMin = mapVector(minimum, (value) => Math.floor(value / cellSize) * cellSize);
  const cells = mapVector(maximum, (value, axis) => {
    const needed = Math.max(1, Math.ceil(value / cellSize) - Math.floor(minimum[axis] / cellSize));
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

/** The most samples a piece's grid may have (the game's largest pieces have about 40 million). */
export const GRID_SAMPLES_MAX = 40_000_000;
/** The most samples of all its materials together: each material has a grid of its own in memory. */
const MATERIAL_SAMPLES_MAX = 160_000_000;

/** Refuses a grid that would take the computer's whole memory, before anything is made of it. */
export function checkGridSize(grid: VoxelGrid, materials = 1): void {
  const count = cellCountOf(grid);
  if (!Number.isFinite(count) || count > GRID_SAMPLES_MAX || count * materials > MATERIAL_SAMPLES_MAX) {
    throw new Error(
      `A piece's grid would have ${count} samples (${grid.size.join("×")}${materials > 1 ? `, ${materials} materials` : ""}), ` +
        `${Math.min(GRID_SAMPLES_MAX, Math.floor(MATERIAL_SAMPLES_MAX / materials))} at most: make the cells larger or the piece smaller.`,
    );
  }
}

/** The world position of sample (x, y, z). */
export function samplePosition(grid: VoxelGrid, x: number, y: number, z: number): Vector3 {
  return [
    grid.origin[0] + x * grid.cellSize,
    grid.origin[1] + y * grid.cellSize,
    grid.origin[2] + z * grid.cellSize,
  ];
}
