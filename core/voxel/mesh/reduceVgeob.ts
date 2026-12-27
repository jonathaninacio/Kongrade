/**
 * Reads the cells of a piece (.vgeob) into a smaller grid: each block of k × k × k cells becomes one sample.
 *
 * Some pieces of the game have hundreds of millions of cells. So the cells are never all in the memory: the file is
 * read run after run, and each run is added at once to the blocks that it goes through.
 */

import { DISTANCE_STEPS, readVgeob } from "../../formats/vgeob.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import type { VoxelGrid } from "../voxelGrid.ts";
import type { DensityGrid } from "./densityGrid.ts";

/** How much of a cell is inside the shape. The surface goes through the middle of a cell whose distance is 0. */
function insideAmount(distance: number): number {
  return Math.min(1, Math.max(0, (DISTANCE_STEPS - distance) / (2 * DISTANCE_STEPS)));
}

/** Reads the cells of a piece. `reduction` is how many cells become one, along each axis. */
export function reduceVgeob(bytes: Uint8Array, grid: Pick<VoxelGrid, "size" | "origin" | "cellSize">, reduction: number): DensityGrid {
  if (!Number.isInteger(reduction) || reduction < 1) {
    throw new Error(`The reduction must be a whole number of at least 1, not ${reduction}.`);
  }
  const size = mapVector(grid.size, (count) => Math.ceil(count / reduction));
  const values = new Float32Array(size[0] * size[1] * size[2]);
  readVgeob(bytes, grid.size[0] * grid.size[1] * grid.size[2], {
    fullCells: (first, count) => addRun(values, grid.size, size, reduction, { first, count, amount: 1 }),
    cell: (first, distance) => addRun(values, grid.size, size, reduction, { first, count: 1, amount: insideAmount(distance) }),
  });
  const cellsInBlock = reduction ** 3;
  for (let index = 0; index < values.length; index++) {
    values[index] = (values[index] ?? 0) / cellsInBlock;
  }
  // The place of a block is the middle of its cells.
  const toMiddle = ((reduction - 1) / 2) * grid.cellSize;
  return { size, values, origin: mapVector(grid.origin, (value) => value + toMiddle), step: reduction * grid.cellSize };
}

/** Cells that follow each other in the file, and that are all as full. */
interface CellRun {
  readonly first: number;
  readonly count: number;
  readonly amount: number;
}

/** Adds a run of cells to the blocks that it goes through. */
function addRun(values: Float32Array, cells: Vector3, blocks: Vector3, reduction: number, { first, count, amount }: CellRun): void {
  const [sizeX, sizeY] = cells;
  const end = first + count;
  let position = first;
  while (position < end) {
    const row = Math.floor(position / sizeX);
    const y = row % sizeY;
    const z = Math.floor(row / sizeY);
    const firstBlock = blocks[0] * (Math.floor(y / reduction) + blocks[1] * Math.floor(z / reduction));
    let x = position - row * sizeX;
    const endX = Math.min(sizeX, x + end - position);
    position += endX - x;
    while (x < endX) {
      const block = Math.floor(x / reduction);
      const nextX = Math.min(endX, (block + 1) * reduction);
      values[firstBlock + block] = (values[firstBlock + block] ?? 0) + amount * (nextX - x);
      x = nextX;
    }
  }
}
