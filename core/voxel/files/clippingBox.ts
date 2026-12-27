/**
 * The box that the game uses to know whether a piece is in view. It hides the piece when this box is out of view.
 *
 * A new piece takes the box of a piece of the game. ⚠️ A box smaller than the piece would hide it while it is still in
 * view.
 */

import { shownNumbers } from "../../formats/numbers.ts";
import type { Box } from "../../geometry/box.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import type { VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

/** The size of the largest box, in metres. It starts at 0 on each axis. */
const LARGEST_BOX = 500;

/**
 * The pieces of the game whose box is used, with the pieces that each box can take. The first one that fits is used.
 */
const CLIPPING_SOURCES: readonly { readonly piece: string; readonly fits: Box }[] = [
  // This one is never hidden from far away.
  { piece: "ForestLevelParts088", fits: { low: [-80, 0, -90], high: [80, 40, 90] } },
  { piece: "CoreLevelParts00", fits: { low: [-40, -10, -40], high: [40, 40, 40] } },
  { piece: "ForestLevelParts146", fits: { low: [0, 0, 0], high: [LARGEST_BOX, LARGEST_BOX, LARGEST_BOX] } },
];

function isInBox({ aabbMin, aabbMax }: Pick<VoxelGrid, "aabbMin" | "aabbMax">, { low, high }: Box): boolean {
  return aabbMin.every((value, axis) => value >= (low[axis] ?? 0)) && aabbMax.every((value, axis) => value <= (high[axis] ?? 0));
}

/** The piece of the game whose box a new piece takes. Undefined when the new piece fits in none. */
function clippingSourceOf(piece: Pick<VoxelGrid, "aabbMin" | "aabbMax">): string | undefined {
  return CLIPPING_SOURCES.find(({ fits }) => isInBox(piece, fits))?.piece;
}

/** The same, but it refuses a piece that fits in no box. */
export function chooseClippingSource(aabbMin: Vector3, aabbMax: Vector3): string {
  const source = clippingSourceOf({ aabbMin, aabbMax });
  if (source === undefined) {
    throw new Error(
      `the piece's box (${shownNumbers(aabbMin)} to ${shownNumbers(aabbMax)}) fits in no visibility box of the game. A big ` +
        `piece must be built between 0 and ${LARGEST_BOX} on each axis of its own frame.`,
    );
  }
  return source;
}

/** A tiny part of a cell, for the numbers that the calculations round. */
const ROUNDING = 1e-9;

/**
 * Moves a large piece so that it fits in the largest box, which starts at 0. The piece stays at the same place in the
 * map: its cells move one way in the frame of the piece, and its position moves the other way.
 *
 * `toWorld` turns a point of the piece into a point of the map. A piece that already fits in a box does not change.
 */
export function inPositiveFrame(
  piece: VoxelPiece,
  position: Vector3,
  toWorld: (point: Vector3) => Vector3,
): { piece: VoxelPiece; position: Vector3; shift: Vector3 } {
  const { grid } = piece;
  if (clippingSourceOf(grid) !== undefined) {
    return { piece, position, shift: [0, 0, 0] };
  }
  // It moves by whole cells, so the cells stay on the grid.
  const shift = mapVector(grid.aabbMin, (low) => (low < 0 ? Math.ceil(-low / grid.cellSize - ROUNDING) * grid.cellSize : 0));
  const moved = (vector: Vector3): Vector3 => mapVector(vector, (value, axis) => value + shift[axis]);
  const [from, to] = [toWorld([0, 0, 0]), toWorld(shift)];
  return {
    piece: { ...piece, grid: { ...grid, aabbMin: moved(grid.aabbMin), aabbMax: moved(grid.aabbMax), origin: moved(grid.origin) } },
    position: mapVector(position, (value, axis) => value - (to[axis] - from[axis])),
    shift,
  };
}
