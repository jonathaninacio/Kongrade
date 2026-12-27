/**
 * Reads the cells of a field into a smaller grid: each block of k × k × k cells becomes one sample, with one material.
 *
 * The material of a block is the one that most of the cells of its surface have. A cell is on the surface when it is
 * neither empty nor full. The full cells do not count, because they are often the rock that is under the grass.
 */

import { decompressZstd } from "../../formats/zstd.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import {
  CELL,
  CHUNK_CELLS,
  chunkCountOf,
  type ChunkFiles,
  type FieldShape,
  firstCellOf,
  FULLEST_DENSITY,
  storedChunks,
  SURFACE_DENSITY,
} from "./fieldFiles.ts";

/**
 * A block with a cell of the ground has at least this value. It is above the level of the surface (see
 * `densityGrid.ts`).
 */
const LEAST_GROUND = 0.6;

export interface AveragedGround {
  /** How many samples there are along X, Y and Z. */
  readonly size: Vector3;
  /** How full each block is, from 0 to 1. X goes first, then Y, then Z. */
  readonly amounts: Float32Array;
  /** The position of the material of each block, in the list of the materials of the scene. */
  readonly materials: Uint8Array;
  /** How sure the material is: 0 when the block has no surface, or when two materials have as many cells. */
  readonly votes: Uint16Array;
}

/** The blocks, while the cells are read. */
interface BlockSums extends AveragedGround {
  readonly reduction: number;
  /** The highest density of the block. `materials` has the material of this cell. */
  readonly densest: Uint8Array;
  /** The material that is winning the vote. */
  readonly winners: Uint8Array;
}

/**
 * `reduction` is how many cells become one, along each axis. The grid has one more sample on each side, which is empty.
 */
export function averageGround(files: ChunkFiles, field: FieldShape, reduction: number): AveragedGround {
  const size = mapVector(field.cells, (count) => Math.ceil(count / reduction) + 2);
  const count = size[0] * size[1] * size[2];
  const blocks: BlockSums = {
    size,
    reduction,
    amounts: new Float32Array(count),
    materials: new Uint8Array(count),
    votes: new Uint16Array(count),
    densest: new Uint8Array(count),
    winners: new Uint8Array(count),
  };
  for (const { index, bytes } of storedChunks(files, chunkCountOf(field))) {
    addChunk(blocks, field, decompressZstd(bytes), firstCellOf(index, field));
  }
  finishBlocks(blocks);
  return blocks;
}

function addChunk(blocks: BlockSums, { cells }: FieldShape, chunk: Uint8Array, first: Vector3): void {
  const { size, reduction } = blocks;
  const cellSize = chunk.length / CHUNK_CELLS;
  for (let cell = 0; cell < CHUNK_CELLS; cell++) {
    const density = chunk[cell * cellSize + CELL.density] ?? 0;
    const x = first[0] + (cell & 7);
    const y = first[1] + ((cell >> 3) & 7);
    const z = first[2] + (cell >> 6);
    if (density > 0 && x < cells[0] && y < cells[1] && z < cells[2]) {
      const row = Math.floor(y / reduction) + 1 + size[1] * (Math.floor(z / reduction) + 1);
      addCell(blocks, Math.floor(x / reduction) + 1 + size[0] * row, density, chunk[cell * cellSize + CELL.material] ?? 0);
    }
  }
}

function addCell({ amounts, densest, materials, winners, votes }: BlockSums, block: number, density: number, material: number): void {
  amounts[block] = (amounts[block] ?? 0) + density;
  if (density >= (densest[block] ?? 0)) {
    densest[block] = density;
    materials[block] = material;
  }
  if (density < FULLEST_DENSITY) {
    // Each cell gives a vote to its material, or takes one from another material. The material with the most cells
    // wins.
    const winnerVotes = votes[block] ?? 0;
    if (winnerVotes === 0) {
      winners[block] = material;
    }
    votes[block] = winners[block] === material ? winnerVotes + 1 : winnerVotes - 1;
  }
}

/** Turns the sums into amounts, and gives each block the material that won. */
function finishBlocks({ reduction, amounts, densest, materials, winners, votes }: BlockSums): void {
  const scale = 1 / (FULLEST_DENSITY * reduction * reduction * reduction);
  for (let block = 0; block < amounts.length; block++) {
    if ((votes[block] ?? 0) > 0) {
      materials[block] = winners[block] ?? 0;
    }
    amounts[block] = (amounts[block] ?? 0) * scale;
    // A ramp or a ledge can be thinner than a block. Without this, it would not be drawn at all.
    if (reduction > 1 && (densest[block] ?? 0) > SURFACE_DENSITY && (amounts[block] ?? 0) <= LEAST_GROUND) {
      amounts[block] = LEAST_GROUND;
    }
  }
}
