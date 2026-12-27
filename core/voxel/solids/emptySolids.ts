/**
 * Finds the pieces that have no ground left. It happens when the blocks that erase take all of it away, or when a block
 * is too small for its cells.
 *
 * ⚠️ The game stops while it loads the map when a piece that breaks is empty. So the patcher leaves such a piece out,
 * and the editor says it before the export.
 *
 * Making a piece takes time. So the functions first look at a few points, which are often enough to know that some
 * ground is left.
 */

import { DISTANCE_STEPS } from "../../formats/vgeob.ts";
import { mapVector, type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import { CELL_SIZE_BY_PARTS_TYPE } from "../files/partsTypes.ts";
import { holdsNothing } from "../voxelPiece.ts";
import { buildSolidPiece } from "./buildSolidPiece.ts";
import { solidBounds, solidMeasure } from "./solidDistance.ts";
import type { Solid } from "./solidTypes.ts";

/** How many points are looked at along each axis of a block. */
const POINTS_PER_AXIS = 9;
/**
 * A model that is this many cells wide along each axis surely has ground. Measuring its triangles would take too long.
 */
const WIDE_MODEL_CELLS = 2;

/** Why nothing is left of a piece. Null when something is left. */
export function emptyPieceReason(solids: readonly Solid[], cellSize: number): "tooSmall" | "erased" | null {
  if (!solids.some((solid) => isWideModel(solid, cellSize)) && writesHoldNoCell(solids, cellSize)) {
    return "tooSmall";
  }
  return isWhollyErased(solids, cellSize) ? "erased" : null;
}

function isWideModel(solid: Solid, cellSize: number): boolean {
  if (solid.effect !== "write" || solid.form !== "model") {
    return false;
  }
  const { low, high } = solidBounds(solid);
  return mapVector(high, (value, axis) => value - low[axis]).every((width) => width >= WIDE_MODEL_CELLS * cellSize);
}

/** Whether the blocks that add ground are too small for their cells: no cell has its middle inside them. */
export function writesHoldNoCell(solids: readonly Solid[], cellSize: number): boolean {
  const writes = solids.filter(({ effect }) => effect === "write");
  if (writes.length === 0 || writes.some((write) => write.form !== "model" && holdsNearestCell(write, cellSize))) {
    return false;
  }
  return holdsNothing(buildSolidPiece(writes, cellSize));
}

/** Whether the cell that is the nearest to the middle of a block is inside the block. */
function holdsNearestCell(solid: Solid, cellSize: number): boolean {
  const nearest = mapVector(solid.center, (value) => Math.round(value / cellSize) * cellSize);
  // The distance of a cell is rounded to one of these steps, so the point must be at least one step inside.
  return solidMeasure(solid)(nearest) < -cellSize / DISTANCE_STEPS;
}

/** Whether the blocks that erase and dig take all the ground away. */
function isWhollyErased(solids: readonly Solid[], cellSize: number): boolean {
  if (solids.every(({ effect }) => effect === "write")) {
    return false;
  }
  if (solids.every(({ form }) => form !== "model") && hasPointLeft(solids, cellSize)) {
    return false;
  }
  return holdsNothing(buildSolidPiece(solids, cellSize));
}

/** Looks at points spread over the blocks that add ground. True when one of them stays. */
function hasPointLeft(solids: readonly Solid[], cellSize: number): boolean {
  const cuts = solids.filter(({ effect }) => effect !== "write");
  return solids
    .filter(({ effect }) => effect === "write")
    .some((write) => {
      const measure = solidMeasure(write);
      const measureCuts = cuts.filter((cut) => cut.effect === "erase" || cut.material === write.material).map(solidMeasure);
      // The point must be one cell away from each surface. Then a cell of the piece is there too.
      return pointsIn(write).some((point) => measure(point) < -cellSize && measureCuts.every((measureCut) => measureCut(point) > cellSize));
    });
}

function pointsIn(solid: Solid): Vector3[] {
  const { low, high } = solidBounds(solid);
  return Array.from({ length: POINTS_PER_AXIS ** 3 }, (_, index) => {
    const steps: Vector3 = [index % POINTS_PER_AXIS, Math.floor(index / POINTS_PER_AXIS) % POINTS_PER_AXIS, Math.floor(index / POINTS_PER_AXIS ** 2)];
    return vectorFrom((axis) => low[axis] + ((high[axis] - low[axis]) * (steps[axis] + 0.5)) / POINTS_PER_AXIS);
  });
}

/**
 * The size of a ball that always has ground, wherever it is, in metres. A point is never farther than √3 ÷ 2 cells from
 * the middle of a cell. The size is rounded up to 10 cm.
 */
export function safeBallSize(cellSize: number): number {
  const size = (Math.sqrt(3) + 1 / DISTANCE_STEPS) * cellSize;
  return Math.ceil(Math.round(size * 1000) / 100) / 10;
}

/** Whether these cells are the smallest ones of the game. */
export function hasSmallestCells(cellSize: number): boolean {
  return Object.values(CELL_SIZE_BY_PARTS_TYPE).every((size) => size >= cellSize);
}
