/**
 * Whether a voxel piece puts ground in the top of an exit tunnel (a tunnel that goes through no ground must be closed). An open tunnel is a hollow tube: the ground a mod puts in its ring closes it, and its peg
 * digs through that ground. With none, the tube is an open hole under a peg that stands on nothing, so the patcher closes
 * it with a stopper (`stopperOperation`, core/bnzon/patchTunnels.ts). Read in the piece's finished cells, whatever it was
 * made from, at points spread over the hole.
 */

import { EMPTY_CELL, FULL_CELL } from "../formats/vgeob.ts";
import { affineOf, applyAffine, invertAffine, type Placement } from "./carve.ts";
import type { ShapedPiece } from "./shapes.ts";
import type { Vector3 } from "./voxelGrid.ts";

/** The top of a tunnel: the middle of its opening, the width of its hole, and how deep ground is looked for. */
export interface TubeTop {
  readonly position: Vector3;
  readonly radius: number;
  readonly depth: number;
}

/** Ground a little higher than the opening counts too, in metres. */
const ABOVE = 1;
/** The points: every half metre down (a cell is 0.4 m or more), on rings this far from the axis, as shares of the radius. */
const STEP = 0.5;
const RINGS = [0, 0.35, 0.7, 0.95] as const;
const POINTS_BY_RING = 8;

function pointsOf(tube: TubeTop): Vector3[] {
  const [x, y, z] = tube.position;
  const points: Vector3[] = [];
  for (const ring of RINGS) {
    for (let turn = 0; turn < (ring === 0 ? 1 : POINTS_BY_RING); turn++) {
      const angle = (turn / POINTS_BY_RING) * 2 * Math.PI;
      for (let down = -ABOVE; down <= tube.depth; down += STEP) {
        points.push([x + Math.sin(angle) * ring * tube.radius, y - down, z + Math.cos(angle) * ring * tube.radius]);
      }
    }
  }
  return points;
}

/** Whether a piece placed at `placement` has ground at one of the tube's points. */
export function hasGroundInTube({ grid, cellsByMaterial }: ShapedPiece, placement: Placement, tube: TubeTop): boolean {
  if (placement.scale.some((scale) => scale === 0)) {
    return false;
  }
  const toPiece = invertAffine(affineOf(placement));
  const [sizeX, sizeY] = grid.size;
  for (const point of pointsOf(tube)) {
    const [x, y, z] = applyAffine(toPiece, point).map((value, axis) => Math.round((value - grid.origin[axis as 0 | 1 | 2]) / grid.cellSize)) as [number, number, number];
    if ([x, y, z].some((index, axis) => index < 0 || index >= grid.size[axis as 0 | 1 | 2])) {
      continue;
    }
    for (const cells of cellsByMaterial.values()) {
      const cell = cells[x + sizeX * (y + sizeY * z)] ?? EMPTY_CELL;
      if (cell === FULL_CELL || (cell !== EMPTY_CELL && cell < 0)) {
        return true;
      }
    }
  }
  return false;
}
