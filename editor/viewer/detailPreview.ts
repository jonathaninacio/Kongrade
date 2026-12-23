/**
 * The example shape of the "Terrain detail" setting (Parameters page): a teapot made of simple shapes (a body, a lid
 * and its knob, an S-shaped spout and a thin handle), sampled on a fine grid, then averaged into blocks of k × k × k
 * cells as a big terrain piece is at that detail (core/voxel/voxelMesh.ts, `reductionFor`), and meshed like the pieces.
 * The thin spout and handle show how small details melt. Nothing comes from the game.
 */

import { maxSamplesOf, type TerrainDetail } from "./appSettings.ts";
import { buildSurfaceNet, reductionFor, type DensityGrid, type TriangleMesh } from "../../core/voxel/voxelMesh.ts";
import type { Vector3 } from "../../core/voxel/voxelGrid.ts";

/** The big piece the preview stands for: about 30 million cells (310 on each side). */
export const REFERENCE_PIECE: Vector3 = [310, 310, 310];
/** Cells of the fine grid across the teapot's width. */
const FINE_CELLS = 96;
/** The teapot fits in this box (its own units). */
const BOX_MIN: Vector3 = [-1.6, -0.75, -1.05];
const BOX_MAX: Vector3 = [1.8, 1.15, 1.05];

/** The block size a big piece gets at this detail (1: all its cells). */
export function previewReductionOf(detail: TerrainDetail): number {
  return reductionFor(REFERENCE_PIECE, maxSamplesOf(detail));
}

function length3(x: number, y: number, z: number): number {
  return Math.hypot(x, y, z);
}

function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  return (length3(x / rx, y / ry, z / rz) - 1) * Math.min(rx, ry, rz);
}

/** A tube from `a` (radius `radiusA`) to `b` (radius `radiusB`), its radius changing evenly along it. */
function taperedTube(x: number, y: number, z: number, a: Vector3, b: Vector3, radiusA: number, radiusB: number): number {
  const [abx, aby, abz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [apx, apy, apz] = [x - a[0], y - a[1], z - a[2]];
  const along = Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz)));
  return length3(apx - abx * along, apy - aby * along, apz - abz * along) - (radiusA + (radiusB - radiusA) * along);
}

/** The spout's middle line in the XY plane (x, y, radius), an "S" from the body to the tip. */
const SPOUT_PATH: readonly (readonly [number, number, number])[] = [
  [0.78, -0.3, 0.16],
  [1.02, -0.36, 0.13],
  [1.22, -0.26, 0.11],
  [1.3, -0.06, 0.095],
  [1.32, 0.12, 0.085],
  [1.42, 0.25, 0.08],
  [1.6, 0.3, 0.085],
];

/** Signed distance to the teapot (negative inside), in its own units. */
export function teapotDistance(x: number, y: number, z: number): number {
  const body = Math.max(ellipsoid(x, y, z, 1, 0.72, 1), -0.62 - y);
  const lid = ellipsoid(x, y - 0.62, z, 0.62, 0.2, 0.62);
  const knob = length3(x, y - 0.88, z) - 0.12;
  // The handle: a ring standing in the XY plane, on the left.
  const ringX = x + 1.02;
  const ring = Math.hypot(Math.hypot(ringX, y - 0.05) - 0.4, z) - 0.085;
  // The spout, an "S": out of the lower body, then up, then out again at its flared tip.
  let spout = Infinity;
  for (let index = 1; index < SPOUT_PATH.length; index++) {
    const from = SPOUT_PATH[index - 1];
    const to = SPOUT_PATH[index];
    if (from !== undefined && to !== undefined) {
      spout = Math.min(spout, taperedTube(x, y, z, [from[0], from[1], 0], [to[0], to[1], 0], from[2], to[2]));
    }
  }
  return Math.min(body, lid, knob, ring, spout);
}

let fineGrid: { size: Vector3; values: Float32Array; step: number } | null = null;

/** The teapot on the fine grid: how much of each cell is inside (0 to 1). Computed once. */
function teapotFineGrid(): { size: Vector3; values: Float32Array; step: number } {
  if (fineGrid !== null) {
    return fineGrid;
  }
  const step = (BOX_MAX[0] - BOX_MIN[0]) / FINE_CELLS;
  const size: Vector3 = [0, 1, 2].map((axis) => Math.ceil(((BOX_MAX[axis] ?? 0) - (BOX_MIN[axis] ?? 0)) / step) + 1) as unknown as Vector3;
  const values = new Float32Array(size[0] * size[1] * size[2]);
  for (let k = 0; k < size[2]; k++) {
    for (let j = 0; j < size[1]; j++) {
      for (let i = 0; i < size[0]; i++) {
        const distance = teapotDistance(BOX_MIN[0] + i * step, BOX_MIN[1] + j * step, BOX_MIN[2] + k * step);
        values[(k * size[1] + j) * size[0] + i] = Math.min(1, Math.max(0, 0.5 - distance / step));
      }
    }
  }
  fineGrid = { size, values, step };
  return fineGrid;
}

/** The teapot averaged into blocks of `reduction`³ cells (with one empty block of margin), then meshed. */
export function teapotMesh(reduction: number): TriangleMesh {
  const fine = teapotFineGrid();
  const block = Math.max(1, Math.floor(reduction));
  const coarse: Vector3 = fine.size.map((count) => Math.ceil(count / block) + 2) as unknown as Vector3;
  const values = new Float32Array(coarse[0] * coarse[1] * coarse[2]);
  for (let k = 0; k < fine.size[2]; k++) {
    for (let j = 0; j < fine.size[1]; j++) {
      for (let i = 0; i < fine.size[0]; i++) {
        const target = ((Math.floor(k / block) + 1) * coarse[1] + Math.floor(j / block) + 1) * coarse[0] + Math.floor(i / block) + 1;
        values[target] = (values[target] ?? 0) + (fine.values[(k * fine.size[1] + j) * fine.size[0] + i] ?? 0) / block ** 3;
      }
    }
  }
  const step = fine.step * block;
  const grid: DensityGrid = {
    size: coarse,
    values,
    origin: [BOX_MIN[0] - step / 2 - step, BOX_MIN[1] - step / 2 - step, BOX_MIN[2] - step / 2 - step],
    step,
  };
  return buildSurfaceNet(grid);
}
