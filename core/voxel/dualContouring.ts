/**
 * Vertex placement from surface points and their normals ("Hermite data"), as dual contouring does: in each block of
 * the mesh, the vertex goes where it best fits the planes of the points that fall in the block (a least-squares fit,
 * the "QEF"), which keeps sharp edges and corners that an average of the points rounds off.
 *
 * The planes are gathered block by block (`addPoint`), then `place` gives the vertex of a block, or null when no point
 * fell in it (the mesher then keeps its own vertex). Small directions of the fit (a flat or a straight edge, where many
 * places fit as well) are left at the points' average, and a vertex is kept inside its block.
 */

import type { Vector3 } from "./voxelGrid.ts";

/** Values kept per block: AᵀA (6), Aᵀb (3), the sum of the points (3) and their count. */
const STRIDE = 13;
/** A direction of the fit whose weight is below this share of the strongest one is left at the average. */
const SMALL_DIRECTION = 0.1;
const JACOBI_SWEEPS = 12;

export class HermiteBlocks {
  private readonly slots = new Map<number, number>();
  private data = new Float64Array(STRIDE * 1024);

  /** Adds a surface point (mesh coordinates) and its normal (unit length) to block `block`. */
  addPoint(block: number, point: Vector3, normal: Vector3): void {
    let slot = this.slots.get(block);
    if (slot === undefined) {
      slot = this.slots.size;
      this.slots.set(block, slot);
      if ((slot + 1) * STRIDE > this.data.length) {
        const grown = new Float64Array(this.data.length * 2);
        grown.set(this.data);
        this.data = grown;
      }
    }
    const at = slot * STRIDE;
    const d = this.data;
    const [nx, ny, nz] = normal;
    const b = nx * point[0] + ny * point[1] + nz * point[2];
    d[at] = (d[at] ?? 0) + nx * nx;
    d[at + 1] = (d[at + 1] ?? 0) + nx * ny;
    d[at + 2] = (d[at + 2] ?? 0) + nx * nz;
    d[at + 3] = (d[at + 3] ?? 0) + ny * ny;
    d[at + 4] = (d[at + 4] ?? 0) + ny * nz;
    d[at + 5] = (d[at + 5] ?? 0) + nz * nz;
    d[at + 6] = (d[at + 6] ?? 0) + nx * b;
    d[at + 7] = (d[at + 7] ?? 0) + ny * b;
    d[at + 8] = (d[at + 8] ?? 0) + nz * b;
    d[at + 9] = (d[at + 9] ?? 0) + point[0];
    d[at + 10] = (d[at + 10] ?? 0) + point[1];
    d[at + 11] = (d[at + 11] ?? 0) + point[2];
    d[at + 12] = (d[at + 12] ?? 0) + 1;
  }

  /** How many blocks received points. */
  get size(): number {
    return this.slots.size;
  }

  /** The vertex of a block, kept between `min` and `max`; null when no point fell in the block. */
  place(block: number, min: Vector3, max: Vector3): Vector3 | null {
    const slot = this.slots.get(block);
    if (slot === undefined) {
      return null;
    }
    const at = slot * STRIDE;
    const d = this.data;
    const count = d[at + 12] ?? 1;
    const mass: Vector3 = [(d[at + 9] ?? 0) / count, (d[at + 10] ?? 0) / count, (d[at + 11] ?? 0) / count];
    const a = [d[at] ?? 0, d[at + 1] ?? 0, d[at + 2] ?? 0, d[at + 3] ?? 0, d[at + 4] ?? 0, d[at + 5] ?? 0] as const;
    // Solved around the average point: AᵀA·x = Aᵀb − AᵀA·mass, then vertex = mass + x.
    const r: Vector3 = [
      (d[at + 6] ?? 0) - (a[0] * mass[0] + a[1] * mass[1] + a[2] * mass[2]),
      (d[at + 7] ?? 0) - (a[1] * mass[0] + a[3] * mass[1] + a[4] * mass[2]),
      (d[at + 8] ?? 0) - (a[2] * mass[0] + a[4] * mass[1] + a[5] * mass[2]),
    ];
    const offset = pseudoInverseTimes(a, r);
    const keep = (axis: 0 | 1 | 2): number => Math.min(max[axis], Math.max(min[axis], mass[axis] + offset[axis]));
    return [keep(0), keep(1), keep(2)];
  }
}

/**
 * x = M⁺·r for the symmetric 3 × 3 matrix M (xx, xy, xz, yy, yz, zz), its small directions dropped (Jacobi
 * eigenvalues).
 */
export function pseudoInverseTimes(m: readonly [number, number, number, number, number, number], r: Vector3): Vector3 {
  const s = [
    [m[0], m[1], m[2]],
    [m[1], m[3], m[4]],
    [m[2], m[4], m[5]],
  ];
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const at = (matrix: number[][], row: number, column: number): number => matrix[row]?.[column] ?? 0;
  const set = (matrix: number[][], row: number, column: number, value: number): void => {
    const line = matrix[row];
    if (line !== undefined) {
      line[column] = value;
    }
  };
  for (let sweep = 0; sweep < JACOBI_SWEEPS; sweep++) {
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      const apq = at(s, p, q);
      if (Math.abs(apq) < 1e-12) {
        continue;
      }
      const theta = (at(s, q, q) - at(s, p, p)) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const sn = t * c;
      for (let k = 0; k < 3; k++) {
        const skp = at(s, k, p);
        const skq = at(s, k, q);
        set(s, k, p, c * skp - sn * skq);
        set(s, k, q, sn * skp + c * skq);
      }
      for (let k = 0; k < 3; k++) {
        const spk = at(s, p, k);
        const sqk = at(s, q, k);
        set(s, p, k, c * spk - sn * sqk);
        set(s, q, k, sn * spk + c * sqk);
      }
      for (let k = 0; k < 3; k++) {
        const vkp = at(v, k, p);
        const vkq = at(v, k, q);
        set(v, k, p, c * vkp - sn * vkq);
        set(v, k, q, sn * vkp + c * vkq);
      }
    }
  }
  const eigen = [at(s, 0, 0), at(s, 1, 1), at(s, 2, 2)];
  const strongest = Math.max(...eigen.map(Math.abs));
  const result: [number, number, number] = [0, 0, 0];
  if (strongest <= 0) {
    return result;
  }
  for (let k = 0; k < 3; k++) {
    const value = eigen[k] ?? 0;
    if (Math.abs(value) < SMALL_DIRECTION * strongest) {
      continue;
    }
    // x += v_k (v_kᵀ r) / λ_k
    const projection = (at(v, 0, k) * r[0] + at(v, 1, k) * r[1] + at(v, 2, k) * r[2]) / value;
    for (let axis = 0; axis < 3; axis++) {
      result[axis as 0 | 1 | 2] += at(v, axis, k) * projection;
    }
  }
  return result;
}
