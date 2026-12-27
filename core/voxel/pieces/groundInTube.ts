/**
 * Looks for ground in the top of an exit tunnel.
 *
 * An open tunnel is a hollow tube. The ground of the mod closes it, and DK digs through this ground. When there is no
 * ground there, the patcher closes the tube itself (see core/bnzon/tunnels/tunnelOperations.ts).
 */

import { EMPTY_CELL } from "../../formats/vgeob.ts";
import { affineOf, applyAffine, invertAffine, type Placement } from "../../geometry/affine.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { isInside } from "../distances.ts";
import { isInGrid, sampleIndex } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

/** The top of a tunnel. The lengths are in metres. */
export interface TubeTop {
  /** The middle of its opening. */
  readonly position: Vector3;
  readonly radius: number;
  /** How deep the ground is looked for. */
  readonly depth: number;
}

/** The ground that is a little higher than the opening counts too, in metres. */
const HEIGHT_ABOVE = 1;
/** The points are this far from each other going down, in metres. The cells of a piece are almost never smaller. */
const STEP_DOWN = 0.5;
/** The points are on circles around the axis. 1 is the radius of the tunnel. */
const CIRCLES = [0, 0.35, 0.7, 0.95] as const;
const POINTS_PER_CIRCLE = 8;

function pointsIn({ position: [x, y, z], radius, depth }: TubeTop): Vector3[] {
  const heights = Array.from({ length: Math.floor((HEIGHT_ABOVE + depth) / STEP_DOWN) + 1 }, (_, step) => y + HEIGHT_ABOVE - step * STEP_DOWN);
  return CIRCLES.flatMap((circle) => {
    const count = circle === 0 ? 1 : POINTS_PER_CIRCLE;
    return Array.from({ length: count }, (_, index) => (index / POINTS_PER_CIRCLE) * 2 * Math.PI).flatMap((angle) =>
      heights.map((height): Vector3 => [x + Math.sin(angle) * circle * radius, height, z + Math.cos(angle) * circle * radius]),
    );
  });
}

/** Whether a piece has ground at one of the points of the tunnel. */
export function hasGroundInTube({ grid, cellsByMaterial }: VoxelPiece, placement: Placement, tube: TubeTop): boolean {
  if (placement.scale.includes(0)) {
    return false;
  }
  const toPiece = invertAffine(affineOf(placement));
  return pointsIn(tube).some((point) => {
    const sample = mapVector(applyAffine(toPiece, point), (value, axis) => Math.round((value - grid.origin[axis]) / grid.cellSize));
    return isInGrid(grid, ...sample) && [...cellsByMaterial.values()].some((cells) => isInside(cells[sampleIndex(grid, ...sample)] ?? EMPTY_CELL));
  });
}
