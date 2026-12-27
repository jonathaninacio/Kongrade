/**
 * The teapot that shows what the setting "Terrain detail" does. Its spout and its handle are thin, so they melt first.
 *
 * It is made of simple shapes, put on a fine grid. Then the grid is averaged and meshed, as the ground of the game is.
 * Nothing of it comes from the game.
 */

import { mapVector, type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import type { DensityGrid } from "../../../core/voxel/mesh/densityGrid.ts";
import { buildSurfaceNet, type TriangleMesh } from "../../../core/voxel/mesh/surfaceNet.ts";

/** The box around the teapot. The body has a radius of 1. */
const BOX_LOW: Vector3 = [-1.6, -0.75, -1.05];
const BOX_HIGH: Vector3 = [1.8, 1.15, 1.05];
/** How many cells the fine grid has along the length of the box. */
const FINE_CELLS = 96;

const BODY_RADII: Vector3 = [1, 0.72, 1];
/** The body is cut flat at this height, so that the teapot stands. */
const BODY_BOTTOM = -0.62;
const LID_RADII: Vector3 = [0.62, 0.2, 0.62];
const LID_HEIGHT = 0.62;
const KNOB = { height: 0.88, radius: 0.12 };
/** The handle is a ring, on the left. `thickness` is the radius of the ring's tube. */
const HANDLE = { x: -1.02, y: 0.05, radius: 0.4, thickness: 0.085 };

interface SpoutPoint {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** The middle line of the spout. It has the shape of an S, from the body to the tip. */
const SPOUT: readonly SpoutPoint[] = [
  { x: 0.78, y: -0.3, radius: 0.16 },
  { x: 1.02, y: -0.36, radius: 0.13 },
  { x: 1.22, y: -0.26, radius: 0.11 },
  { x: 1.3, y: -0.06, radius: 0.095 },
  { x: 1.32, y: 0.12, radius: 0.085 },
  { x: 1.42, y: 0.25, radius: 0.08 },
  { x: 1.6, y: 0.3, radius: 0.085 },
];
const SPOUT_TUBES = SPOUT.slice(1).map((to, index) => ({ from: SPOUT[index] ?? to, to }));

interface FilledGrid {
  readonly size: Vector3;
  /** How much of each cell is inside the teapot, from 0 to 1. */
  readonly values: Float32Array;
}

const FINE_STEP = (BOX_HIGH[0] - BOX_LOW[0]) / FINE_CELLS;
let keptFineGrid: FilledGrid | null = null;

/** The teapot as a mesh. `reduction` cells of the fine grid, on each side, become one. */
export function teapotMesh(reduction: number): TriangleMesh {
  const block = Math.max(1, Math.floor(reduction));
  keptFineGrid ??= makeFineGrid();
  const step = FINE_STEP * block;
  // The averaged grid has one more empty cell on each side.
  const grid: DensityGrid = { ...averaged(keptFineGrid, block), origin: mapVector(BOX_LOW, (low) => low - step / 2 - step), step };
  return buildSurfaceNet(grid);
}

/** The distance from a point to the teapot. It is negative inside. */
export function teapotDistance(x: number, y: number, z: number): number {
  const body = Math.max(ellipsoidDistance(x, y, z, BODY_RADII), BODY_BOTTOM - y);
  const lid = ellipsoidDistance(x, y - LID_HEIGHT, z, LID_RADII);
  const knob = Math.hypot(x, y - KNOB.height, z) - KNOB.radius;
  const handle = Math.hypot(Math.hypot(x - HANDLE.x, y - HANDLE.y) - HANDLE.radius, z) - HANDLE.thickness;
  const spout = SPOUT_TUBES.map(({ from, to }) => tubeDistance(x, y, z, from, to));
  return Math.min(body, lid, knob, handle, ...spout);
}

function ellipsoidDistance(x: number, y: number, z: number, [radiusX, radiusY, radiusZ]: Vector3): number {
  return (Math.hypot(x / radiusX, y / radiusY, z / radiusZ) - 1) * Math.min(radiusX, radiusY, radiusZ);
}

/** The distance to a tube between two points. Its radius changes evenly from one to the other. */
function tubeDistance(x: number, y: number, z: number, from: SpoutPoint, to: SpoutPoint): number {
  const [lengthX, lengthY] = [to.x - from.x, to.y - from.y];
  const [awayX, awayY] = [x - from.x, y - from.y];
  const along = Math.min(1, Math.max(0, (awayX * lengthX + awayY * lengthY) / (lengthX * lengthX + lengthY * lengthY)));
  return Math.hypot(awayX - lengthX * along, awayY - lengthY * along, z) - (from.radius + (to.radius - from.radius) * along);
}

function makeFineGrid(): FilledGrid {
  const size = vectorFrom((axis) => Math.ceil((BOX_HIGH[axis] - BOX_LOW[axis]) / FINE_STEP) + 1);
  const values = new Float32Array(size[0] * size[1] * size[2]);
  let cell = 0;
  for (let k = 0; k < size[2]; k++) {
    for (let j = 0; j < size[1]; j++) {
      for (let i = 0; i < size[0]; i++) {
        const distance = teapotDistance(BOX_LOW[0] + i * FINE_STEP, BOX_LOW[1] + j * FINE_STEP, BOX_LOW[2] + k * FINE_STEP);
        values[cell++] = Math.min(1, Math.max(0, 0.5 - distance / FINE_STEP));
      }
    }
  }
  return { size, values };
}

/** The grid with `block` cells, on each side, averaged into one. */
function averaged({ size: [width, height, depth], values: fine }: FilledGrid, block: number): FilledGrid {
  const size = mapVector([width, height, depth], (count) => Math.ceil(count / block) + 2);
  const values = new Float32Array(size[0] * size[1] * size[2]);
  let cell = 0;
  for (let k = 0; k < depth; k++) {
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const target = ((Math.floor(k / block) + 1) * size[1] + Math.floor(j / block) + 1) * size[0] + Math.floor(i / block) + 1;
        values[target] = (values[target] ?? 0) + (fine[cell++] ?? 0) / block ** 3;
      }
    }
  }
  return { size, values };
}
