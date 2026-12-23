/**
 * The game's voxel data format (".vgeob"), read and written.
 *
 * A voxel piece is a 3D grid of cells. Each cell holds a signed distance to the surface of the shape, on one byte:
 * v / 127 cell, positive outside, negative inside (127 = one cell outside, 0 = on the surface, -127 = one cell inside).
 * Cells far from the surface are simply "full" or "empty".
 *
 * File layout (little-endian):
 *   "VGEOB" (5 bytes), then a 32-bit record count, then one 9-byte record per explicit cell:
 *   [v: signed byte][empty count: u32][full count: u32].
 * The game walks the grid with X changing fastest, then Y, then Z. For each record it writes `full count` full cells,
 * then `empty count` empty cells, then the one explicit cell with value v. Cells after the last record stay empty.
 *
 * Because of this order, a full cell can never come right after an empty one: an explicit cell must stand between
 * them. `cellsFromSignedDistance` makes sure of this.
 *
 * Grid frame: the samples are placed from the centre of the piece's box (see `core/voxel/voxelGrid.ts`).
 */

const MAGIC = "VGEOB";
const HEADER_SIZE = 9;
const RECORD_SIZE = 9;

/** Markers used in a decoded grid, outside the range of a signed byte. */
export const FULL_CELL = 1000;
export const EMPTY_CELL = -1000;

/** The distance value of a cell on the inside edge, used where a full cell would follow an empty one. */
const INSIDE_EDGE_VALUE = -127;
const BYTE_DISTANCE_SCALE = 127;
const MAXIMUM_EXPLICIT_INSIDE = -128;

/** A decoded grid: one value per cell (FULL_CELL, EMPTY_CELL or -128..127), X fastest, then Y, then Z. */
export type VoxelCells = Int16Array;

/**
 * Rounds to the nearest whole number, and an exact half to the nearest even number (2.5 → 2, -63.5 → -64).
 * ⚠️ This is not `Math.round` (which sends -63.5 to -63): it is the rounding of the Python prototype (numpy `rint`),
 * so that a piece built here has exactly the same bytes as the same piece built by the prototype.
 */
export function roundHalfToEven(value: number): number {
  const floor = Math.floor(value);
  const difference = value - floor;
  if (difference > 0.5) {
    return floor + 1;
  }
  if (difference < 0.5) {
    return floor;
  }
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * Turns signed distances (in world units, positive outside) into cells. Cells less than one cell away from the surface
 * keep their distance; the others become full or empty.
 */
export function cellsFromSignedDistance(distances: Float64Array, cellSize: number): VoxelCells {
  const cells = new Int16Array(distances.length);
  for (let index = 0; index < distances.length; index++) {
    const quantised = roundHalfToEven(((distances[index] ?? 0) / cellSize) * BYTE_DISTANCE_SCALE);
    cells[index] =
      quantised >= BYTE_DISTANCE_SCALE ? EMPTY_CELL : quantised <= MAXIMUM_EXPLICIT_INSIDE ? FULL_CELL : quantised;
  }
  // The format needs an explicit cell between an empty cell and a full cell that follows it.
  for (let index = 1; index < cells.length; index++) {
    if (cells[index - 1] === EMPTY_CELL && cells[index] === FULL_CELL) {
      cells[index] = INSIDE_EDGE_VALUE;
    }
  }
  // The last non-empty cell must be explicit, or its full run would have no record to end it.
  for (let index = cells.length - 1; index >= 0; index--) {
    if (cells[index] !== EMPTY_CELL) {
      if (cells[index] === FULL_CELL) {
        cells[index] = INSIDE_EDGE_VALUE;
      }
      break;
    }
  }
  return cells;
}

export function encodeVgeob(cells: VoxelCells): Uint8Array {
  const records: { value: number; empty: number; full: number }[] = [];
  let full = 0;
  let empty = 0;
  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index] ?? EMPTY_CELL;
    if (cell === FULL_CELL) {
      if (empty > 0) {
        throw new Error(`Cell ${index} is full right after an empty cell: an explicit cell must stand between them.`);
      }
      full++;
    } else if (cell === EMPTY_CELL) {
      empty++;
    } else {
      records.push({ value: cell, empty, full });
      full = 0;
      empty = 0;
    }
  }
  if (full > 0) {
    throw new Error("The grid ends with full cells that no explicit cell closes.");
  }
  const bytes = new Uint8Array(HEADER_SIZE + RECORD_SIZE * records.length);
  const view = new DataView(bytes.buffer);
  for (let position = 0; position < MAGIC.length; position++) {
    bytes[position] = MAGIC.charCodeAt(position);
  }
  view.setUint32(5, records.length, true);
  records.forEach((record, position) => {
    const offset = HEADER_SIZE + RECORD_SIZE * position;
    view.setInt8(offset, record.value);
    view.setUint32(offset + 1, record.empty, true);
    view.setUint32(offset + 5, record.full, true);
  });
  return bytes;
}

/** Decodes a .vgeob file into `cellCount` cells (the grid size comes from the piece's geometry description). */
export function decodeVgeob(bytes: Uint8Array, cellCount: number): VoxelCells {
  const signature = String.fromCharCode(...bytes.subarray(0, MAGIC.length));
  if (signature !== MAGIC) {
    throw new Error(`This is not a .vgeob file: it starts with "${signature}".`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const recordCount = view.getUint32(5, true);
  if (bytes.length < HEADER_SIZE + RECORD_SIZE * recordCount) {
    throw new Error(`This .vgeob file announces ${recordCount} records but is too short for them.`);
  }
  const cells = new Int16Array(cellCount).fill(EMPTY_CELL);
  let position = 0;
  for (let record = 0; record < recordCount; record++) {
    const offset = HEADER_SIZE + RECORD_SIZE * record;
    const value = view.getInt8(offset);
    const empty = view.getUint32(offset + 1, true);
    const full = view.getUint32(offset + 5, true);
    if (position + full + empty + 1 > cellCount) {
      throw new Error(`This .vgeob file describes more than the ${cellCount} cells of its grid.`);
    }
    cells.fill(FULL_CELL, position, position + full);
    position += full + empty;
    cells[position] = value;
    position++;
  }
  return cells;
}
