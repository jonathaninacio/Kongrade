/**
 * Draws the surface of the ground from a grid of samples, with triangles.
 *
 * Eight samples that are next to each other are the corners of a block. A block that the surface goes through gets one
 * vertex. Then the vertices are joined: when one sample is inside the ground and the next one is outside, the four
 * blocks around these two samples make two triangles. This method is called "surface nets".
 */

import type { Vector3 } from "../../geometry/vector3.ts";
import { type DensityGrid, SURFACE_LEVEL } from "./densityGrid.ts";
import type { SurfacePlanes } from "./SurfacePlanes.ts";

export interface TriangleMesh {
  /** Three numbers for each vertex. */
  readonly positions: Float32Array;
  /** Three vertices for each triangle. They turn counter-clockwise when the triangle is seen from outside. */
  readonly indices: Uint32Array;
}

/** The corners of a block, in steps from its first sample. */
const CORNERS: readonly Vector3[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
/** The twelve edges of a block. Each one joins two corners. */
const EDGES: readonly (readonly [number, number])[] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];
/** The vertex number of a block that has none. */
const NO_VERTEX = -1;

/** The number of blocks along each axis. */
export function blocksOf({ size }: Pick<DensityGrid, "size">): Vector3 {
  return [size[0] - 1, size[1] - 1, size[2] - 1];
}

/**
 * Draws the surface. With `planes`, a vertex goes where the planes of its block meet, so the sharp edges stay sharp.
 * Without a plane in the block, the vertex goes to the middle of the places where the surface crosses the edges of the
 * block.
 */
export function buildSurfaceNet(grid: DensityGrid, planes?: SurfacePlanes): TriangleMesh {
  if (blocksOf(grid).some((count) => count < 1)) {
    return { positions: new Float32Array(0), indices: new Uint32Array(0) };
  }
  const { positions, vertexOfBlock } = placeVertices(grid, planes);
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(joinVertices(grid, vertexOfBlock)) };
}

/** Puts a vertex in each block that the surface goes through. */
function placeVertices(grid: DensityGrid, planes: SurfacePlanes | undefined): { positions: number[]; vertexOfBlock: Int32Array } {
  const { origin, step } = grid;
  const [sizeX, sizeY] = grid.size;
  const [blocksX, blocksY, blocksZ] = blocksOf(grid);
  const vertexOfBlock = new Int32Array(blocksX * blocksY * blocksZ).fill(NO_VERTEX);
  const positions: number[] = [];
  const cornerSteps = CORNERS.map(([x, y, z]) => x + sizeX * (y + sizeY * z));
  const corners = new Float64Array(CORNERS.length);
  let block = 0;
  for (let z = 0; z < blocksZ; z++) {
    for (let y = 0; y < blocksY; y++) {
      for (let x = 0; x < blocksX; x++, block++) {
        const insideCount = readCorners(grid.values, x + sizeX * (y + sizeY * z), cornerSteps, corners);
        if (insideCount > 0 && insideCount < CORNERS.length) {
          const low: Vector3 = [origin[0] + x * step, origin[1] + y * step, origin[2] + z * step];
          const high: Vector3 = [origin[0] + (x + 1) * step, origin[1] + (y + 1) * step, origin[2] + (z + 1) * step];
          const vertex = planes?.meetingPoint(block, { low, high }) ?? middleOfCrossings([x, y, z], corners, grid);
          vertexOfBlock[block] = positions.length / 3;
          positions.push(vertex[0], vertex[1], vertex[2]);
        }
      }
    }
  }
  return { positions, vertexOfBlock };
}

/** Copies the values of the corners of a block into `corners`. Gives how many are inside the ground. */
function readCorners(values: Float32Array, first: number, steps: readonly number[], corners: Float64Array): number {
  let insideCount = 0;
  for (let corner = 0; corner < steps.length; corner++) {
    const value = values[first + (steps[corner] ?? 0)] ?? 0;
    corners[corner] = value;
    if (value > SURFACE_LEVEL) {
      insideCount++;
    }
  }
  return insideCount;
}

/** The middle of the places where the surface crosses the edges of a block. */
function middleOfCrossings(block: Vector3, corners: Float64Array, { origin, step }: DensityGrid): Vector3 {
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let count = 0;
  for (const [from, to] of EDGES) {
    const first = corners[from] ?? 0;
    const second = corners[to] ?? 0;
    const start = CORNERS[from];
    const end = CORNERS[to];
    if (first > SURFACE_LEVEL !== second > SURFACE_LEVEL && start !== undefined && end !== undefined) {
      const along = (SURFACE_LEVEL - first) / (second - first);
      sumX += start[0] + along * (end[0] - start[0]);
      sumY += start[1] + along * (end[1] - start[1]);
      sumZ += start[2] + along * (end[2] - start[2]);
      count++;
    }
  }
  return [origin[0] + (block[0] + sumX / count) * step, origin[1] + (block[1] + sumY / count) * step, origin[2] + (block[2] + sumZ / count) * step];
}

/**
 * Makes the triangles between the vertices. Two samples that are next to each other, one inside and one outside, have
 * four blocks around them.
 */
function joinVertices(grid: DensityGrid, vertexOfBlock: Int32Array): number[] {
  const { values } = grid;
  const [sizeX, sizeY, sizeZ] = grid.size;
  const [blocksX, blocksY, blocksZ] = blocksOf(grid);
  const rowOfBlocks = blocksX;
  const layerOfBlocks = blocksX * blocksY;
  const indices: number[] = [];
  const isInside = (sample: number): boolean => (values[sample] ?? 0) > SURFACE_LEVEL;
  /** Joins the vertices of a block and of the blocks before it, `firstStep` and `secondStep` away. */
  const join = (block: number, firstStep: number, secondStep: number, isInsideFirst: boolean): void => {
    const beforeBoth = vertexOfBlock[block - firstStep - secondStep] ?? NO_VERTEX;
    const beforeFirst = vertexOfBlock[block - firstStep] ?? NO_VERTEX;
    const own = vertexOfBlock[block] ?? NO_VERTEX;
    const beforeSecond = vertexOfBlock[block - secondStep] ?? NO_VERTEX;
    if (beforeBoth === NO_VERTEX || beforeFirst === NO_VERTEX || own === NO_VERTEX || beforeSecond === NO_VERTEX) {
      return;
    }
    // The order of the corners says which side of a triangle is outside.
    if (isInsideFirst) {
      indices.push(beforeBoth, beforeFirst, own, beforeBoth, own, beforeSecond);
    } else {
      indices.push(beforeBoth, own, beforeFirst, beforeBoth, beforeSecond, own);
    }
  };
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const sample = x + sizeX * (y + sizeY * z);
        const block = x + blocksX * (y + blocksY * z);
        const inside = isInside(sample);
        // Along each axis, the sample needs a block before it and a block after it.
        const isBetweenX = x > 0 && x < blocksX;
        const isBetweenY = y > 0 && y < blocksY;
        const isBetweenZ = z > 0 && z < blocksZ;
        if (x < blocksX && isBetweenY && isBetweenZ && isInside(sample + 1) !== inside) {
          join(block, layerOfBlocks, rowOfBlocks, inside);
        }
        if (y < blocksY && isBetweenX && isBetweenZ && isInside(sample + sizeX) !== inside) {
          join(block, 1, layerOfBlocks, inside);
        }
        if (z < blocksZ && isBetweenX && isBetweenY && isInside(sample + sizeX * sizeY) !== inside) {
          join(block, rowOfBlocks, 1, inside);
        }
      }
    }
  }
  return indices;
}
