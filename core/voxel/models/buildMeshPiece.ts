/**
 * Makes a voxel piece from the 3D models of an author.
 *
 * Each sample of the grid gets its distance to the nearest triangle. The distance is less than 0 when the sample is
 * inside the model.
 */

import { cellsFromSignedDistance } from "../../formats/vgeob.ts";
import { type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import { joinShape } from "../distances.ts";
import { cellCountOf, GRID_SAMPLES_MAX, makeGridAround, sampleIndex, sampleOfIndex, samplePosition, type VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";
import { samplesInside } from "./insideModel.ts";
import { meshBounds, type MeshElement, TRIANGLE_SIZE } from "./meshElement.ts";
import { distanceToTriangle, triangleAt } from "./triangleDistance.ts";

/** Only the samples that are this near a triangle are measured, in cells. The other ones are just full or empty. */
const MEASURED_CELLS = 1.5;

interface MeshPieceOptions {
  /** The most samples that the grid can have. */
  readonly maxSamples?: number;
  /**
   * A place where the piece must have no ground. It gives the distance of a point to this place, less than 0 inside it.
   */
  readonly hole?: ((point: Vector3) => number) | undefined;
}

/** How many samples the grid of a piece has with this size of cells. */
export function meshSampleCount(elements: readonly MeshElement[], cellSize: number): number {
  return cellCountOf(makeGridAround(meshBounds(elements), cellSize));
}

/** Makes the piece. The parts that have the same material are joined. */
export function buildMeshPiece(elements: readonly MeshElement[], cellSize: number, { maxSamples = GRID_SAMPLES_MAX, hole }: MeshPieceOptions = {}): VoxelPiece {
  const grid = makeGridAround(meshBounds(elements), cellSize);
  const count = cellCountOf(grid);
  if (count > maxSamples) {
    throw new Error(
      `The piece's grid would have ${count} samples (${grid.size.join("×")}), ${maxSamples} at most: ` +
        "make the cells larger or the model smaller.",
    );
  }
  const distances = distancesByMaterial(elements, grid);
  if (hole !== undefined) {
    distances.forEach((ofMaterial) => cutHole(ofMaterial, grid, hole));
  }
  const materials = [...distances].sort(([a], [b]) => (a < b ? -1 : 1));
  return { grid, cellsByMaterial: new Map(materials.map(([material, ofMaterial]) => [material, cellsFromSignedDistance(ofMaterial, cellSize)])) };
}

/** The distances of each material at every sample of a grid. */
export function distancesByMaterial(elements: readonly MeshElement[], grid: VoxelGrid): Map<string, Float64Array> {
  const byMaterial = new Map<string, Float64Array>();
  for (const { triangles, material } of elements) {
    const distances = distancesToModel(triangles, grid);
    const joined = byMaterial.get(material);
    if (joined === undefined) {
      byMaterial.set(material, distances);
    } else {
      joinShape(joined, distances);
    }
  }
  return byMaterial;
}

/** The distances to one model. A sample that is far from its surface has Infinity, or -Infinity when it is inside. */
function distancesToModel(triangles: Float32Array, grid: VoxelGrid): Float64Array {
  const distances = new Float64Array(cellCountOf(grid)).fill(Infinity);
  for (let at = 0; at < triangles.length; at += TRIANGLE_SIZE) {
    measureAround(distances, triangles, at, grid);
  }
  const inside = samplesInside(triangles, grid);
  for (let index = 0; index < distances.length; index++) {
    if (inside[index] === 1) {
      distances[index] = -(distances[index] ?? Infinity);
    }
  }
  return distances;
}

/** Measures the samples that are near the triangle at this place of the list. */
function measureAround(distances: Float64Array, triangles: Float32Array, at: number, grid: VoxelGrid): void {
  const { origin, cellSize, size } = grid;
  const triangle = triangleAt(triangles, at);
  const { a, b, c } = triangle;
  const first = vectorFrom((axis) => Math.max(0, Math.floor((Math.min(a[axis], b[axis], c[axis]) - origin[axis]) / cellSize - MEASURED_CELLS)));
  const last = vectorFrom((axis) => Math.min(size[axis] - 1, Math.ceil((Math.max(a[axis], b[axis], c[axis]) - origin[axis]) / cellSize + MEASURED_CELLS)));
  for (let z = first[2]; z <= last[2]; z++) {
    for (let y = first[1]; y <= last[1]; y++) {
      for (let x = first[0]; x <= last[0]; x++) {
        const index = sampleIndex(grid, x, y, z);
        distances[index] = Math.min(distances[index] ?? Infinity, distanceToTriangle(samplePosition(grid, x, y, z), triangle));
      }
    }
  }
}

function cutHole(distances: Float64Array, grid: VoxelGrid, hole: (point: Vector3) => number): void {
  for (let index = 0; index < distances.length; index++) {
    const point = samplePosition(grid, ...sampleOfIndex(grid, index));
    distances[index] = Math.max(distances[index] ?? Infinity, -hole(point));
  }
}
