/**
 * Turns the voxel data of a piece into a triangle mesh, to show it on screen.
 *
 * Some game pieces have hundreds of millions of cells, so the data is never fully decoded: it is read as it is stored
 * (runs of full and empty cells, and explicit cells), and averaged at once into blocks of k × k × k cells (`reduceVgeob`).
 * Each block keeps how much of it is inside the shape, from 0 (empty) to 1 (full).
 *
 * The surface is then drawn with "surface nets" (`buildSurfaceNet`): one vertex in each block of 8 samples that the
 * surface crosses, placed at the average of the crossing points of its edges, and one quad for each edge between two
 * samples, one inside and one outside. Simple, watertight, and good enough to look at the map.
 */

import type { Vector3 } from "./voxelGrid.ts";
import type { HermiteBlocks } from "./dualContouring.ts";

const MAGIC = "VGEOB";
const HEADER_SIZE = 9;
const RECORD_SIZE = 9;
/** A sample is inside the shape when more than half of it is inside. */
const SURFACE_LEVEL = 0.5;
const BYTE_DISTANCE_SCALE = 127;

/** Inside amounts on a grid of samples, X fastest, then Y, then Z, and where the samples are in the piece's frame. */
export interface DensityGrid {
  readonly size: Vector3;
  /** 0 = outside … 1 = inside. */
  readonly values: Float32Array;
  /** The position of sample (0, 0, 0). */
  readonly origin: Vector3;
  /** The distance between two samples. */
  readonly step: number;
}

/** A triangle mesh: 3 coordinates per vertex, 3 vertex numbers per triangle (counter-clockwise seen from outside). */
export interface TriangleMesh {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

/** The smallest block size k that keeps the grid at or below `maxSamples` samples. */
export function reductionFor(gridSize: Vector3, maxSamples: number): number {
  const cells = gridSize[0] * gridSize[1] * gridSize[2];
  return Math.max(1, Math.ceil(Math.cbrt(cells / maxSamples)));
}

/** How much of a cell is inside: full cells 1, empty cells 0, and a distance v (in 1/127 cell, + outside) in between. */
function insideAmount(distance: number): number {
  return Math.min(1, Math.max(0, (BYTE_DISTANCE_SCALE - distance) / (2 * BYTE_DISTANCE_SCALE)));
}

/**
 * Reads a .vgeob file and averages it into blocks of `reduction`³ cells. `gridSize` and `cellSize` come from the piece's
 * description; `firstSample` is the position of its sample (0, 0, 0) (core/voxel/voxelGrid.ts, `gameOrigin`).
 */
export function reduceVgeob(
  bytes: Uint8Array,
  gridSize: Vector3,
  firstSample: Vector3,
  cellSize: number,
  reduction: number,
): DensityGrid {
  const signature = String.fromCharCode(...bytes.subarray(0, MAGIC.length));
  if (signature !== MAGIC) {
    throw new Error(`This is not a .vgeob file: it starts with "${signature}".`);
  }
  if (!Number.isInteger(reduction) || reduction < 1) {
    throw new Error(`The reduction must be a whole number of at least 1, not ${reduction}.`);
  }
  const [sizeX, sizeY, sizeZ] = gridSize;
  const cellCount = sizeX * sizeY * sizeZ;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const recordCount = view.getUint32(5, true);
  if (bytes.length < HEADER_SIZE + RECORD_SIZE * recordCount) {
    throw new Error(`This .vgeob file announces ${recordCount} records but is too short for them.`);
  }
  const k = reduction;
  const outX = Math.ceil(sizeX / k);
  const outY = Math.ceil(sizeY / k);
  const outZ = Math.ceil(sizeZ / k);
  const sums = new Float32Array(outX * outY * outZ);
  const plane = sizeX * sizeY;

  /** Adds `amount` to each of the `count` cells from cell number `start` on. */
  const addRun = (start: number, count: number, amount: number): void => {
    let position = start;
    let left = count;
    while (left > 0) {
      const z = Math.floor(position / plane);
      const rest = position - z * plane;
      const y = Math.floor(rest / sizeX);
      const x = rest - y * sizeX;
      const inRow = Math.min(left, sizeX - x);
      const rowBase = (Math.floor(z / k) * outY + Math.floor(y / k)) * outX;
      let cellX = x;
      const end = x + inRow;
      while (cellX < end) {
        const bucket = Math.floor(cellX / k);
        const bucketEnd = Math.min(end, (bucket + 1) * k);
        sums[rowBase + bucket] = (sums[rowBase + bucket] ?? 0) + amount * (bucketEnd - cellX);
        cellX = bucketEnd;
      }
      position += inRow;
      left -= inRow;
    }
  };

  let position = 0;
  for (let record = 0; record < recordCount; record++) {
    const offset = HEADER_SIZE + RECORD_SIZE * record;
    const distance = view.getInt8(offset);
    const empty = view.getUint32(offset + 1, true);
    const full = view.getUint32(offset + 5, true);
    if (position + full + empty + 1 > cellCount) {
      throw new Error(`This .vgeob file describes more than the ${cellCount} cells of its grid.`);
    }
    if (full > 0) {
      addRun(position, full, 1);
    }
    position += full + empty;
    const amount = insideAmount(distance);
    if (amount > 0) {
      addRun(position, 1, amount);
    }
    position += 1;
  }

  const blockVolume = k * k * k;
  for (let index = 0; index < sums.length; index++) {
    sums[index] = (sums[index] ?? 0) / blockVolume;
  }
  // A block's position is the middle of its cells.
  const toMiddle = ((k - 1) / 2) * cellSize;
  return {
    size: [outX, outY, outZ],
    values: sums,
    origin: [firstSample[0] + toMiddle, firstSample[1] + toMiddle, firstSample[2] + toMiddle],
    step: k * cellSize,
  };
}

/** The 8 corners of a block of samples, and its 12 edges as pairs of corners. */
const CORNERS: readonly Vector3[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const EDGES: readonly (readonly [number, number])[] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Draws the surface where the inside amount crosses one half. With `hermite` (surface points and normals gathered by
 * block, block = x + (sizeX − 1)·(y + (sizeY − 1)·z)), a block's vertex is placed by them (dual contouring: sharp
 * edges kept); a block without points keeps the average of its crossings.
 */
export function buildSurfaceNet(grid: DensityGrid, hermite?: HermiteBlocks): TriangleMesh {
  const [sizeX, sizeY, sizeZ] = grid.size;
  const { values, origin, step } = grid;
  const blocksX = sizeX - 1;
  const blocksY = sizeY - 1;
  const blocksZ = sizeZ - 1;
  if (blocksX < 1 || blocksY < 1 || blocksZ < 1) {
    return { positions: new Float32Array(0), indices: new Uint32Array(0) };
  }
  const value = (x: number, y: number, z: number): number => values[x + sizeX * (y + sizeY * z)] ?? 0;
  const vertexOfBlock = new Int32Array(blocksX * blocksY * blocksZ).fill(-1);
  const positions: number[] = [];
  const corner = new Float64Array(8);

  for (let z = 0; z < blocksZ; z++) {
    for (let y = 0; y < blocksY; y++) {
      for (let x = 0; x < blocksX; x++) {
        let insideCount = 0;
        for (let index = 0; index < 8; index++) {
          const offset = CORNERS[index] ?? [0, 0, 0];
          const amount = value(x + offset[0], y + offset[1], z + offset[2]);
          corner[index] = amount;
          if (amount > SURFACE_LEVEL) {
            insideCount++;
          }
        }
        if (insideCount === 0 || insideCount === 8) {
          continue;
        }
        let sumX = 0;
        let sumY = 0;
        let sumZ = 0;
        let crossings = 0;
        for (const [from, to] of EDGES) {
          const a = corner[from] ?? 0;
          const b = corner[to] ?? 0;
          if (a > SURFACE_LEVEL === b > SURFACE_LEVEL) {
            continue;
          }
          const t = (SURFACE_LEVEL - a) / (b - a);
          const start = CORNERS[from] ?? [0, 0, 0];
          const end = CORNERS[to] ?? [0, 0, 0];
          sumX += start[0] + t * (end[0] - start[0]);
          sumY += start[1] + t * (end[1] - start[1]);
          sumZ += start[2] + t * (end[2] - start[2]);
          crossings++;
        }
        const blockIndex = x + blocksX * (y + blocksY * z);
        vertexOfBlock[blockIndex] = positions.length / 3;
        const placed =
          hermite?.place(
            blockIndex,
            [origin[0] + x * step, origin[1] + y * step, origin[2] + z * step],
            [origin[0] + (x + 1) * step, origin[1] + (y + 1) * step, origin[2] + (z + 1) * step],
          ) ?? null;
        if (placed !== null) {
          positions.push(placed[0], placed[1], placed[2]);
          continue;
        }
        positions.push(
          origin[0] + (x + sumX / crossings) * step,
          origin[1] + (y + sumY / crossings) * step,
          origin[2] + (z + sumZ / crossings) * step,
        );
      }
    }
  }

  const indices: number[] = [];
  const block = (x: number, y: number, z: number): number => vertexOfBlock[x + blocksX * (y + blocksY * z)] ?? -1;
  /** One quad a-b-c-d; `insideFirst` says that the first sample of the edge is the inside one. */
  const quad = (a: number, b: number, c: number, d: number, insideFirst: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) {
      return;
    }
    if (insideFirst) {
      indices.push(a, b, c, a, c, d);
    } else {
      indices.push(a, c, b, a, d, c);
    }
  };
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const inside = value(x, y, z) > SURFACE_LEVEL;
        if (x < blocksX && y > 0 && z > 0 && y < blocksY && z < blocksZ && value(x + 1, y, z) > SURFACE_LEVEL !== inside) {
          quad(block(x, y - 1, z - 1), block(x, y, z - 1), block(x, y, z), block(x, y - 1, z), inside);
        }
        if (y < blocksY && x > 0 && z > 0 && x < blocksX && z < blocksZ && value(x, y + 1, z) > SURFACE_LEVEL !== inside) {
          quad(block(x - 1, y, z - 1), block(x - 1, y, z), block(x, y, z), block(x, y, z - 1), inside);
        }
        if (z < blocksZ && x > 0 && y > 0 && x < blocksX && y < blocksY && value(x, y, z + 1) > SURFACE_LEVEL !== inside) {
          quad(block(x - 1, y - 1, z), block(x, y - 1, z), block(x, y, z), block(x - 1, y, z), inside);
        }
      }
    }
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}
