/**
 * Eraser pieces: a voxel piece marked `IsEraser` takes its matter away from the pieces it overlaps (the game digs a
 * hole with it; for example the reception island of the rhinodrome is carved by another piece placed at the same
 * point). The viewer carves the same way before meshing: each sample of a piece keeps the matter that no eraser
 * covers, `min(piece, 1 − eraser)`, the eraser being read where the sample is (through both placements).
 */

import type { DensityGrid } from "./voxelMesh.ts";
import type { Vector3 } from "./voxelGrid.ts";

/** Where a piece is placed: position, rotation in degrees (turned X first, then Y, then Z), and scale. */
export interface Placement {
  readonly position: Vector3;
  readonly rotation: Vector3;
  readonly scale: Vector3;
}

/** An affine transform as a 3 × 4 matrix, row by row: [m00 m01 m02 tx, m10 m11 m12 ty, m20 m21 m22 tz]. */
export type Affine = readonly number[];

const DEGREES = Math.PI / 180;

/** The transform of a placement (the same as the viewer's: rotation order Z·Y·X, then the scale first). */
export function affineOf(placement: Placement): Affine {
  const [ax, ay, az] = placement.rotation.map((angle) => angle * DEGREES) as [number, number, number];
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  // R = Rz · Ry · Rx
  const rotation = [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
  const [kx, ky, kz] = placement.scale;
  const [tx, ty, tz] = placement.position;
  const at = (index: number): number => rotation[index] ?? 0;
  return [
    at(0) * kx, at(1) * ky, at(2) * kz, tx,
    at(3) * kx, at(4) * ky, at(5) * kz, ty,
    at(6) * kx, at(7) * ky, at(8) * kz, tz,
  ];
}

export function applyAffine(matrix: Affine, point: Vector3): Vector3 {
  const m = (index: number): number => matrix[index] ?? 0;
  const [x, y, z] = point;
  return [
    m(0) * x + m(1) * y + m(2) * z + m(3),
    m(4) * x + m(5) * y + m(6) * z + m(7),
    m(8) * x + m(9) * y + m(10) * z + m(11),
  ];
}

export function invertAffine(matrix: Affine): Affine {
  const m = (index: number): number => matrix[index] ?? 0;
  const [a, b, c, d, e, f, g, h, i] = [m(0), m(1), m(2), m(4), m(5), m(6), m(8), m(9), m(10)];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) {
    throw new Error("This placement has a zero scale: it cannot be inverted.");
  }
  const inverse = [
    (e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det,
    (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det,
    (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det,
  ];
  const n = (index: number): number => inverse[index] ?? 0;
  const [tx, ty, tz] = [m(3), m(7), m(11)];
  return [
    n(0), n(1), n(2), -(n(0) * tx + n(1) * ty + n(2) * tz),
    n(3), n(4), n(5), -(n(3) * tx + n(4) * ty + n(5) * tz),
    n(6), n(7), n(8), -(n(6) * tx + n(7) * ty + n(8) * tz),
  ];
}

/** `second` after `first`: the transform that applies `first`, then `second`. */
export function chainAffine(first: Affine, second: Affine): Affine {
  const a = (index: number): number => second[index] ?? 0;
  const b = (index: number): number => first[index] ?? 0;
  const result: number[] = [];
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 4; column++) {
      let value = column === 3 ? a(row * 4 + 3) : 0;
      for (let k = 0; k < 3; k++) {
        value += a(row * 4 + k) * b(k * 4 + column);
      }
      result.push(value);
    }
  }
  return result;
}

/** The inside amount of a grid at a point of its piece's frame (trilinear between samples; 0 outside the grid). */
export function sampleDensity(grid: DensityGrid, point: Vector3): number {
  const [sizeX, sizeY, sizeZ] = grid.size;
  const fx = (point[0] - grid.origin[0]) / grid.step;
  const fy = (point[1] - grid.origin[1]) / grid.step;
  const fz = (point[2] - grid.origin[2]) / grid.step;
  if (fx < 0 || fy < 0 || fz < 0 || fx > sizeX - 1 || fy > sizeY - 1 || fz > sizeZ - 1) {
    return 0;
  }
  const x0 = Math.min(sizeX - 2, Math.floor(fx));
  const y0 = Math.min(sizeY - 2, Math.floor(fy));
  const z0 = Math.min(sizeZ - 2, Math.floor(fz));
  if (x0 < 0 || y0 < 0 || z0 < 0) {
    return grid.values[0] ?? 0;
  }
  const [tx, ty, tz] = [fx - x0, fy - y0, fz - z0];
  const value = (x: number, y: number, z: number): number => grid.values[(z * sizeY + y) * sizeX + x] ?? 0;
  const along = (y: number, z: number): number => value(x0, y, z) * (1 - tx) + value(x0 + 1, y, z) * tx;
  const plane = (z: number): number => along(y0, z) * (1 - ty) + along(y0 + 1, z) * ty;
  return plane(z0) * (1 - tz) + plane(z0 + 1) * tz;
}

/** An eraser: its grids (one per material: its matter is all of them) and where it is placed. */
export interface Eraser {
  readonly grids: readonly DensityGrid[];
  readonly placement: Placement;
}

/** A copy of `grid` (a piece placed at `placement`) with the matter of the erasers taken away. */
export function carveGrid(grid: DensityGrid, placement: Placement, erasers: readonly Eraser[]): DensityGrid {
  const toWorld = affineOf(placement);
  const toErasers = erasers.map((eraser) => ({ grids: eraser.grids, fromPiece: chainAffine(toWorld, invertAffine(affineOf(eraser.placement))) }));
  const values = new Float32Array(grid.values);
  const [sizeX, sizeY, sizeZ] = grid.size;
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const index = (z * sizeY + y) * sizeX + x;
        const inside = values[index] ?? 0;
        if (inside <= 0) {
          continue;
        }
        const point: Vector3 = [grid.origin[0] + x * grid.step, grid.origin[1] + y * grid.step, grid.origin[2] + z * grid.step];
        let erased = 0;
        for (const eraser of toErasers) {
          const inEraser = applyAffine(eraser.fromPiece, point);
          for (const eraserGrid of eraser.grids) {
            erased = Math.max(erased, sampleDensity(eraserGrid, inEraser));
          }
        }
        values[index] = Math.min(inside, 1 - erased);
      }
    }
  }
  return { ...grid, values };
}

/** The box of a grid once placed, in world coordinates. */
export function placedBounds(
  grid: Pick<DensityGrid, "origin" | "size" | "step">,
  placement: Placement,
): { min: Vector3; max: Vector3 } {
  const matrix = affineOf(placement);
  const far = grid.size.map((count, axis) => (grid.origin[axis] ?? 0) + (count - 1) * grid.step) as unknown as Vector3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let corner = 0; corner < 8; corner++) {
    const point = applyAffine(matrix, [
      corner & 1 ? far[0] : grid.origin[0],
      corner & 2 ? far[1] : grid.origin[1],
      corner & 4 ? far[2] : grid.origin[2],
    ]);
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] ?? Infinity, point[axis] ?? 0);
      max[axis] = Math.max(max[axis] ?? -Infinity, point[axis] ?? 0);
    }
  }
  return { min: min as unknown as Vector3, max: max as unknown as Vector3 };
}

export function boundsOverlap(a: { min: Vector3; max: Vector3 }, b: { min: Vector3; max: Vector3 }): boolean {
  return [0, 1, 2].every((axis) => (a.min[axis] ?? 0) <= (b.max[axis] ?? 0) && (b.min[axis] ?? 0) <= (a.max[axis] ?? 0));
}
