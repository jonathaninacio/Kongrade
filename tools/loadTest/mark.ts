/**
 * What shows in the game that a load test is installed: a column of rock near the arrival, with a post for each block.
 */

import type { WrittenOperation } from "../../core/bnzon/writtenOperations.ts";
import { rockCylinder, rockPiece } from "./testOperations.ts";

/** Beside the first checkpoint of the rhinodrome. */
export const MARK_PLACE = { X: 306, Y: 44, Z: -30 };
const POSTS_IN_ROW = 10;
/** In metres. */
const POST_SPACING = 1.6;

export function markOperation(map: string, blockCount: number): WrittenOperation {
  const posts = Array.from({ length: blockCount }, (_, index) =>
    rockCylinder(0.5, 2.5, [4 + (index % POSTS_IN_ROW) * POST_SPACING, Math.floor(index / POSTS_IN_ROW) * POST_SPACING]));
  return rockPiece(map, "BnzLoadMark", "load-mark", MARK_PLACE, [rockCylinder(1.5, 25), ...posts]);
}
