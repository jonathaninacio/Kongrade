/**
 * Makes the list of the voxel pieces that the Write blocks of a mod give. A block is one piece, and the blocks that are
 * baked together are one piece too. The Erase and Dig blocks that touch a piece cut it.
 *
 * The preview and the export both use this list, so they show and write the same pieces.
 */

import { type Box, boxAroundBoxes, boxesOverlap } from "../../../core/geometry/box.ts";
import { type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import { type RainfallPaint, rainGrowthCells } from "../../../core/voxel/rain/rainfallAreas.ts";
import { solidBounds } from "../../../core/voxel/solids/solidDistance.ts";
import { cellSizeOf } from "../blocks/pieceCells.ts";
import { isVoxelSolid, voxelSolidOf } from "../blocks/voxelSolid.ts";
import type { ImportedModel } from "../document/importedModel.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { rainsOn } from "../rain/rainOrder.ts";
import { bakedLeads, bakedMembers } from "./bakedGroups.ts";
import { type BlockSolid, solidOfBlock, solidOfBlockSolid } from "./blockSolids.ts";

/** The space between a piece and its origin, in metres. A patch rounds the places to 0.1 mm, and this is more. */
const ORIGIN_MARGIN = 0.01;

export interface WriteBlockPiece {
  /** The block of the piece. For blocks that are baked together, it is the first one. */
  readonly block: ModPlacement;
  /** The name of the block, or the name of the group. */
  readonly label: string;
  /** How many Write blocks the piece is made of. */
  readonly writes: number;
  readonly origin: Vector3;
  /** The Write solids, then the Erase and Dig ones. */
  readonly solids: readonly BlockSolid[];
}

export function writeBlockPieces(
  placements: readonly ModPlacement[],
  models: readonly ImportedModel[] = [],
  rains: readonly RainfallPaint[] = [],
): WriteBlockPiece[] {
  const blocks = placements.filter(isVoxelSolid);
  const cuts = blocks.filter((block) => !isWrite(block));
  const leads = bakedLeads(placements);
  return blocks.filter(isWrite).flatMap((block) => {
    const lead = leads.get(block.id);
    if (lead !== undefined && lead !== block.id) {
      return []; // The first block of its group gives the piece.
    }
    const group = lead === undefined ? null : (block.group ?? "");
    const members = group === null ? [block] : bakedMembers(placements, group);
    const piece = pieceOf({ block, members, cuts, models, rains });
    return piece === null ? [] : [{ block, label: group ?? block.label, ...piece }];
  });
}

function isWrite(block: ModPlacement): boolean {
  return voxelSolidOf(block).effect === "write";
}

interface PieceParts {
  readonly block: ModPlacement;
  /** Its Write blocks. */
  readonly members: readonly ModPlacement[];
  /** All the Erase and Dig blocks of the mod. */
  readonly cuts: readonly ModPlacement[];
  readonly models: readonly ImportedModel[];
  readonly rains: readonly RainfallPaint[];
}

/** Null: no block of the piece has a shape, because their models are gone. */
function pieceOf({ block, members, cuts, models, rains }: PieceParts): Pick<WriteBlockPiece, "writes" | "origin" | "solids"> | null {
  const solidsFrom = (origin: Vector3, chosen: readonly ModPlacement[]): BlockSolid[] => chosen.flatMap((member) => solidOfBlock(member, origin, models) ?? []);
  const aroundBlock = solidsFrom(block.position, members);
  if (aroundBlock.length === 0) {
    return null;
  }
  const origin = originOf(block, boxAroundBoxes(aroundBlock.map(boxOf)), rainsOn(block, rains));
  const writes = solidsFrom(origin, members);
  const boxes = writes.map(boxOf);
  const cutting = solidsFrom(origin, cuts).filter((cut) => {
    const cutBox = boxOf(cut);
    return boxes.some((box) => boxesOverlap(box, cutBox));
  });
  return { writes: writes.length, origin, solids: [...writes, ...cutting] };
}

function boxOf(solid: BlockSolid): Box {
  return solidBounds(solidOfBlockSolid(solid));
}

/**
 * Puts the origin of a piece under its lowest corner. The game shows a piece only inside a box that starts at its
 * origin and is at most 500 m wide, so a large piece could disappear with another origin. The rains add some ground
 * around the piece, and the origin leaves room for it.
 */
function originOf(block: ModPlacement, { low }: Box, rains: readonly RainfallPaint[]): Vector3 {
  const cellSize = cellSizeOf(block);
  const margin = rainGrowthCells(rains, cellSize) * cellSize + ORIGIN_MARGIN;
  return vectorFrom((axis) => block.position[axis] + low[axis] - margin);
}
