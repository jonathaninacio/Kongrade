/**
 * Finds the samples of a grid that are inside a model.
 *
 * A straight line goes along X through each row of samples. Each time the line goes through a triangle, it enters the
 * model or leaves it. So a sample is inside when the line has met an odd number of triangles before it. The model must
 * be closed (see `openEdges.ts`).
 */

import type { AxisIndex, Vector3 } from "../../geometry/vector3.ts";
import type { VoxelGrid } from "../voxelGrid.ts";
import { TRIANGLE_SIZE } from "./meshElement.ts";
import { type Triangle, triangleAt } from "./triangleDistance.ts";

/**
 * The lines are moved by a very small part of a cell. Without it, a line could go exactly through the side that two
 * triangles share.
 */
const LINE_SHIFT: Vector3 = [0, 1.37e-5, 2.91e-5];
/** A triangle that is seen from its side has almost no surface along X. A line never goes through it. */
const NO_SURFACE = 1e-20;

/** One number for each sample: 1 inside the model, 0 outside. */
export function samplesInside(triangles: Float32Array, grid: VoxelGrid): Uint8Array {
  const [sizeX, sizeY, sizeZ] = grid.size;
  const crossings = new Uint8Array(sizeZ * sizeY * (sizeX + 1));
  for (let at = 0; at < triangles.length; at += TRIANGLE_SIZE) {
    addCrossings(crossings, triangleAt(triangles, at), grid);
  }
  const inside = new Uint8Array(sizeX * sizeY * sizeZ);
  for (let row = 0; row < sizeY * sizeZ; row++) {
    let isInside = 0;
    for (let x = 0; x < sizeX; x++) {
      isInside ^= crossings[row * (sizeX + 1) + x] ?? 0;
      inside[row * sizeX + x] = isInside;
    }
  }
  return inside;
}

/**
 * Marks where the lines go through a triangle: on the first sample after it. Two marks on the same sample take each
 * other away. A row has one more place than its samples, for the triangles that are after all of them.
 */
function addCrossings(crossings: Uint8Array, { a, b, c, ab, ac }: Triangle, { origin, cellSize, size }: VoxelGrid): void {
  const surface = ab[1] * ac[2] - ac[1] * ab[2];
  if (Math.abs(surface) <= NO_SURFACE) {
    return;
  }
  const shift = (axis: AxisIndex): number => LINE_SHIFT[axis] * cellSize;
  const firstLine = (axis: AxisIndex): number => Math.max(0, Math.ceil((Math.min(a[axis], b[axis], c[axis]) - origin[axis] - shift(axis)) / cellSize));
  const lastLine = (axis: AxisIndex): number =>
    Math.min(size[axis] - 1, Math.floor((Math.max(a[axis], b[axis], c[axis]) - origin[axis] - shift(axis)) / cellSize));
  const lastY = lastLine(1);
  const lastZ = lastLine(2);
  for (let z = firstLine(2); z <= lastZ; z++) {
    const fromAz = origin[2] + z * cellSize + shift(2) - a[2];
    for (let y = firstLine(1); y <= lastY; y++) {
      const fromAy = origin[1] + y * cellSize + shift(1) - a[1];
      const alongAb = (fromAy * ac[2] - ac[1] * fromAz) / surface;
      const alongAc = (ab[1] * fromAz - fromAy * ab[2]) / surface;
      if (alongAb >= 0 && alongAc >= 0 && alongAb + alongAc <= 1) {
        const x = a[0] + alongAb * ab[0] + alongAc * ac[0];
        const sample = Math.min(size[0], Math.max(0, Math.floor((x - origin[0]) / cellSize) + 1));
        const place = (z * size[1] + y) * (size[0] + 1) + sample;
        crossings[place] = (crossings[place] ?? 0) ^ 1;
      }
    }
  }
}
