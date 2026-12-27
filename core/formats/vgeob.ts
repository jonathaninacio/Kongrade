/**
 * Reads and writes the cells of a voxel piece (.vgeob).
 *
 * A piece is a box of cells. Each cell says how far it is from the surface of the shape: more than 0 outside, less than
 * 0 inside. A cell that is farther than one cell from the surface is only "full" or "empty".
 *
 * The file has "VGEOB", the number of its records, then the records. A record has the distance of one cell, how many
 * empty cells and how many full cells come before it. The full cells come first, then the empty ones, then the cell
 * itself. X goes first, then Y, then Z. The cells after the last record are empty.
 *
 * So a full cell can never follow an empty one: there must be a cell with a distance between them.
 */

import { ByteReader } from "../binary/ByteReader.ts";
import { ByteWriter } from "../binary/ByteWriter.ts";

const MAGIC = "VGEOB";
const RECORD_COUNT_PLACE = MAGIC.length;
const HEADER_SIZE = 9;
const RECORD = { size: 9, distance: 0, emptyCount: 1, fullCount: 5 } as const;

/** What a cell holds when it has no distance. These numbers are never a distance. */
export const FULL_CELL = 1000;
export const EMPTY_CELL = -1000;

/** How many steps of distance there are in the length of a cell. */
export const DISTANCE_STEPS = 127;
/** The distance of a cell that is just inside the shape. */
const INSIDE = -DISTANCE_STEPS;
/** The lowest distance that fits in one byte. */
const LOWEST_DISTANCE = -128;

/** The cells of a piece: FULL_CELL, EMPTY_CELL or a distance. X goes first, then Y, then Z. */
export type VoxelCells = Int16Array;

/**
 * Rounds to the nearest whole number. A number that is exactly between two goes to the even one: 2.5 becomes 2, and
 * -63.5 becomes -64.
 */
export function roundHalfToEven(value: number): number {
  const floor = Math.floor(value);
  const rest = value - floor;
  const goesUp = rest > 0.5 || (rest === 0.5 && floor % 2 !== 0);
  return goesUp ? floor + 1 : floor;
}

/** Makes the cells of a shape from the distance of each one. `cellSize` and the distances have the same unit. */
export function cellsFromSignedDistance(distances: Float64Array, cellSize: number): VoxelCells {
  const cells = new Int16Array(distances.length);
  for (let index = 0; index < distances.length; index++) {
    const steps = roundHalfToEven(((distances[index] ?? 0) / cellSize) * DISTANCE_STEPS);
    cells[index] = steps >= DISTANCE_STEPS ? EMPTY_CELL : steps <= LOWEST_DISTANCE ? FULL_CELL : steps;
  }
  closeFullCells(cells);
  return cells;
}

/**
 * Gives a distance to the full cells that the file could not have: the ones that follow an empty cell, and the last
 * one.
 */
function closeFullCells(cells: VoxelCells): void {
  for (let index = 1; index < cells.length; index++) {
    if (cells[index - 1] === EMPTY_CELL && cells[index] === FULL_CELL) {
      cells[index] = INSIDE;
    }
  }
  const last = cells.findLastIndex((cell) => cell !== EMPTY_CELL);
  if (cells[last] === FULL_CELL) {
    cells[last] = INSIDE;
  }
}

export function encodeVgeob(cells: VoxelCells): Uint8Array {
  const file = new ByteWriter();
  file.writeBytes(new TextEncoder().encode(MAGIC));
  file.writeUint32(0);
  let recordCount = 0;
  let fullCount = 0;
  let emptyCount = 0;
  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index] ?? EMPTY_CELL;
    if (cell === EMPTY_CELL) {
      emptyCount++;
    } else if (cell !== FULL_CELL) {
      file.writeUint8(cell & 0xff);
      file.writeUint32(emptyCount);
      file.writeUint32(fullCount);
      recordCount++;
      fullCount = 0;
      emptyCount = 0;
    } else if (emptyCount > 0) {
      throw new Error(`Cell ${index} is full right after an empty cell: an explicit cell must stand between them.`);
    } else {
      fullCount++;
    }
  }
  if (fullCount > 0) {
    throw new Error("The grid ends with full cells that no explicit cell closes.");
  }
  file.setUint32At(RECORD_COUNT_PLACE, recordCount);
  return file.toBytes();
}

/** Receives the cells of a file, in their order. The empty cells are not told. */
export interface VgeobVisitor {
  /** `count` full cells that follow each other. */
  fullCells(first: number, count: number): void;
  /** A cell with a distance. */
  cell(index: number, distance: number): void;
}

/** Reads a file without keeping its cells in the memory. `cellCount` is how many cells the grid of the piece has. */
export function readVgeob(bytes: Uint8Array, cellCount: number, visitor: VgeobVisitor): void {
  const file = new ByteReader(bytes);
  const magic = file.readAscii(0, Math.min(MAGIC.length, bytes.length));
  if (magic !== MAGIC) {
    throw new Error(`This is not a .vgeob file: it starts with "${magic}".`);
  }
  const recordCount = file.readUint32(RECORD_COUNT_PLACE);
  if (bytes.length < HEADER_SIZE + RECORD.size * recordCount) {
    throw new Error(`This .vgeob file announces ${recordCount} records but is too short for them.`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let index = 0;
  for (let record = 0; record < recordCount; record++) {
    const at = HEADER_SIZE + RECORD.size * record;
    const emptyCount = view.getUint32(at + RECORD.emptyCount, true);
    const fullCount = view.getUint32(at + RECORD.fullCount, true);
    if (index + fullCount + emptyCount + 1 > cellCount) {
      throw new Error(`This .vgeob file describes more than the ${cellCount} cells of its grid.`);
    }
    if (fullCount > 0) {
      visitor.fullCells(index, fullCount);
    }
    index += fullCount + emptyCount;
    visitor.cell(index, view.getInt8(at + RECORD.distance));
    index++;
  }
}

/** Reads all the cells of a piece. `cellCount` is how many cells its grid has. */
export function decodeVgeob(bytes: Uint8Array, cellCount: number): VoxelCells {
  const cells = new Int16Array(cellCount).fill(EMPTY_CELL);
  readVgeob(bytes, cellCount, {
    fullCells: (first, count) => cells.fill(FULL_CELL, first, first + count),
    cell: (index, distance) => {
      cells[index] = distance;
    },
  });
  return cells;
}
