/**
 * A voxel piece made from 3D models (STL triangles), as the voxel workshop prototype did ("outils/atelier_voxel/
 * voxelize.py", validated in the game) and as Blender's voxel remesher does: a signed distance on the piece's grid,
 * then cells (`cellsFromSignedDistance`).
 *
 *   1. inside or outside: a ray along +X goes through each row (y, z) of samples; the number of faces it crosses before a
 *      sample says whether the sample is inside (odd) or outside (even). The model must be closed (`openEdgeCount`);
 *   2. distance: each triangle gives the exact distance (its closest point, Ericson's method) to the samples within 1.5
 *      cells of its box; the smallest is kept. Farther samples only need to be full or empty;
 *   3. signed: negative inside, positive outside.
 *
 * Each element is one model in one material; the elements of a material are joined (the smallest distance), as the
 * game's pieces of several materials share one box and one grid.
 */

import { cellsFromSignedDistance, type VoxelCells } from "../formats/vgeob.ts";
import type { ShapedPiece } from "./shapes.ts";
import { cellCountOf, makeGridAround, type Vector3 } from "./voxelGrid.ts";

/** One model of a piece and its material slot ("Rock_Type_00"). */
export interface MeshElement {
  /** 9 numbers per triangle: the x, y, z of its three corners, in metres, in the piece's own frame. */
  readonly triangles: Float32Array;
  readonly material: string;
}

/** The most samples a piece made from models may have (its grid, margins included). */
export const MESH_PIECE_MAX_SAMPLES = 40_000_000;

/** How far from a triangle (in cells) the exact distance is measured. */
const BAND_CELLS = 1.5;

/** The box around every corner of the elements. */
export function meshBounds(elements: readonly MeshElement[]): { minimum: Vector3; maximum: Vector3 } {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const { triangles } of elements) {
    for (let index = 0; index < triangles.length; index++) {
      const axis = index % 3;
      const value = triangles[index] ?? 0;
      low[axis] = Math.min(low[axis] ?? Infinity, value);
      high[axis] = Math.max(high[axis] ?? -Infinity, value);
    }
  }
  if (!Number.isFinite(low[0])) {
    throw new Error("A piece made from models needs at least one triangle.");
  }
  return { minimum: low as unknown as Vector3, maximum: high as unknown as Vector3 };
}

/** The number of samples the piece's grid would have, for a cell size (to warn before building). */
export function meshSampleCount(elements: readonly MeshElement[], cellSize: number): number {
  const { minimum, maximum } = meshBounds(elements);
  return cellCountOf(makeGridAround(minimum, maximum, cellSize));
}

/**
 * Inside the closed model: 1 per sample (X fastest, then Y, then Z). The rays are moved by a tiny odd amount so that
 * they never pass exactly through an edge or a corner.
 */
function insideMask(triangles: Float32Array, origin: Vector3, cell: number, size: Vector3): Uint8Array {
  const [nx, ny, nz] = size;
  const shiftY = 1.37e-5 * cell;
  const shiftZ = 2.91e-5 * cell;
  // Where the parity switches: on the first sample after each crossing.
  const toggles = new Uint8Array(nz * ny * (nx + 1));
  for (let start = 0; start < triangles.length; start += 9) {
    const ay = triangles[start + 1] ?? 0;
    const az = triangles[start + 2] ?? 0;
    const by = triangles[start + 4] ?? 0;
    const bz = triangles[start + 5] ?? 0;
    const cy = triangles[start + 7] ?? 0;
    const cz = triangles[start + 8] ?? 0;
    const d = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
    if (Math.abs(d) <= 1e-20) {
      continue;
    }
    const ax = triangles[start] ?? 0;
    const bx = triangles[start + 3] ?? 0;
    const cx = triangles[start + 6] ?? 0;
    const firstJ = Math.max(0, Math.ceil((Math.min(ay, by, cy) - origin[1] - shiftY) / cell));
    const lastJ = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - origin[1] - shiftY) / cell));
    const firstK = Math.max(0, Math.ceil((Math.min(az, bz, cz) - origin[2] - shiftZ) / cell));
    const lastK = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - origin[2] - shiftZ) / cell));
    for (let k = firstK; k <= lastK; k++) {
      const pz = origin[2] + k * cell + shiftZ;
      for (let j = firstJ; j <= lastJ; j++) {
        const py = origin[1] + j * cell + shiftY;
        const u = ((py - ay) * (cz - az) - (cy - ay) * (pz - az)) / d;
        const v = ((by - ay) * (pz - az) - (py - ay) * (bz - az)) / d;
        if (u < 0 || v < 0 || u + v > 1) {
          continue;
        }
        const x = ax + u * (bx - ax) + v * (cx - ax);
        const i = Math.min(nx, Math.max(0, Math.floor((x - origin[0]) / cell) + 1));
        const at = (k * ny + j) * (nx + 1) + i;
        toggles[at] = (toggles[at] ?? 0) ^ 1;
      }
    }
  }
  const inside = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      let parity = 0;
      const row = (k * ny + j) * (nx + 1);
      const out = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) {
        parity ^= toggles[row + i] ?? 0;
        inside[out + i] = parity;
      }
    }
  }
  return inside;
}

/** The distance from point p to triangle (a, b, c) (Ericson, Real-Time Collision Detection, 5.1.5). */
function distanceToTriangle(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  const at = (x: number, y: number, z: number): number => Math.hypot(px - x, py - y, pz - z);
  if (d1 <= 0 && d2 <= 0) {
    return at(ax, ay, az);
  }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    return at(bx, by, bz);
  }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const t = d1 / (d1 - d3);
    return at(ax + abx * t, ay + aby * t, az + abz * t);
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    return at(cx, cy, cz);
  }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const t = d2 / (d2 - d6);
    return at(ax + acx * t, ay + acy * t, az + acz * t);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return at(bx + (cx - bx) * t, by + (cy - by) * t, bz + (cz - bz) * t);
  }
  const denominator = 1 / (va + vb + vc);
  const v = vb * denominator;
  const w = vc * denominator;
  return at(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

/** Signed distances of one element on the grid (from `origin`, X fastest): exact near its surface, ±Infinity farther. */
export function signedDistances(triangles: Float32Array, origin: Vector3, cell: number, size: Vector3): Float64Array {
  const [nx, ny, nz] = size;
  const distances = new Float64Array(nx * ny * nz).fill(Infinity);
  for (let start = 0; start < triangles.length; start += 9) {
    const t = (index: number): number => triangles[start + index] ?? 0;
    const first = [0, 1, 2].map((axis) =>
      Math.max(0, Math.floor((Math.min(t(axis), t(axis + 3), t(axis + 6)) - (origin[axis] ?? 0)) / cell - BAND_CELLS)),
    );
    const last = [0, 1, 2].map((axis) =>
      Math.min((size[axis] ?? 1) - 1, Math.ceil((Math.max(t(axis), t(axis + 3), t(axis + 6)) - (origin[axis] ?? 0)) / cell + BAND_CELLS)),
    );
    for (let k = first[2] ?? 0; k <= (last[2] ?? -1); k++) {
      const pz = origin[2] + k * cell;
      for (let j = first[1] ?? 0; j <= (last[1] ?? -1); j++) {
        const py = origin[1] + j * cell;
        for (let i = first[0] ?? 0; i <= (last[0] ?? -1); i++) {
          const distance = distanceToTriangle(origin[0] + i * cell, py, pz, t(0), t(1), t(2), t(3), t(4), t(5), t(6), t(7), t(8));
          const index = (k * ny + j) * nx + i;
          if (distance < (distances[index] ?? Infinity)) {
            distances[index] = distance;
          }
        }
      }
    }
  }
  const inside = insideMask(triangles, origin, cell, size);
  for (let index = 0; index < distances.length; index++) {
    if (inside[index] === 1) {
      distances[index] = -(distances[index] ?? Infinity);
    }
  }
  return distances;
}

/** Builds the cells of a piece made from models, on a grid of `cellSize` that holds all of them. */
/**
 * `carve`, if given: the signed distance to a place where the piece must have no cells (negative inside it), in the
 * models' frame; its cells there are left out, as if that place were cut away from every model.
 */
export function buildMeshPiece(elements: readonly MeshElement[], cellSize: number, maxSamples = MESH_PIECE_MAX_SAMPLES, carve?: (point: Vector3) => number): ShapedPiece {
  const { minimum, maximum } = meshBounds(elements);
  const grid = makeGridAround(minimum, maximum, cellSize);
  const count = cellCountOf(grid);
  if (count > maxSamples) {
    throw new Error(
      `The piece's grid would have ${count} samples (${grid.size.join("×")}), ${maxSamples} at most: ` +
        "make the cells larger or the model smaller.",
    );
  }
  const { origin } = grid;
  const byMaterial = new Map<string, Float64Array>();
  for (const element of elements) {
    const distances = signedDistances(element.triangles, origin, cellSize, grid.size);
    const joined = byMaterial.get(element.material);
    if (joined === undefined) {
      byMaterial.set(element.material, distances);
    } else {
      for (let index = 0; index < joined.length; index++) {
        joined[index] = Math.min(joined[index] ?? Infinity, distances[index] ?? Infinity);
      }
    }
  }
  if (carve !== undefined) {
    const [sizeX, sizeY] = grid.size;
    for (const distances of byMaterial.values()) {
      for (let index = 0; index < distances.length; index++) {
        const point: Vector3 = [origin[0] + (index % sizeX) * cellSize, origin[1] + (Math.floor(index / sizeX) % sizeY) * cellSize, origin[2] + Math.floor(index / (sizeX * sizeY)) * cellSize];
        distances[index] = Math.max(distances[index] ?? Infinity, -carve(point));
      }
    }
  }
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const material of [...byMaterial.keys()].sort()) {
    cellsByMaterial.set(material, cellsFromSignedDistance(byMaterial.get(material) ?? new Float64Array(), cellSize));
  }
  return { grid, cellsByMaterial };
}

/** The edges that do not belong to exactly two triangles (0: the model is closed, its inside is well defined). */
export function openEdgeCount(triangles: Float32Array): number {
  const corners = new Map<string, number>();
  const cornerId = (start: number): number => {
    const key = `${(triangles[start] ?? 0).toFixed(5)},${(triangles[start + 1] ?? 0).toFixed(5)},${(triangles[start + 2] ?? 0).toFixed(5)}`;
    let id = corners.get(key);
    if (id === undefined) {
      id = corners.size;
      corners.set(key, id);
    }
    return id;
  };
  const edges = new Map<string, number>();
  for (let start = 0; start < triangles.length; start += 9) {
    const ids = [cornerId(start), cornerId(start + 3), cornerId(start + 6)];
    for (let side = 0; side < 3; side++) {
      const a = ids[side] ?? 0;
      const b = ids[(side + 1) % 3] ?? 0;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const count of edges.values()) {
    if (count !== 2) {
      open++;
    }
  }
  return open;
}
