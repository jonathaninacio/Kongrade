/**
 * Makes the list of what Create must draw to show the ground of a mod as the game will show it: with the rains, the
 * materials and the cuts.
 *
 * This is what "Bake" shows in the 3D view. It is only an image: the mod does not change. A job of the list is one
 * voxel piece: a piece of the game, or one that
 * is made of Write blocks. The main program makes the pieces (`previewMeshes.ts`).
 */

import type { Placement } from "../../../core/geometry/affine.ts";
import type { RainfallPaint } from "../../../core/voxel/rain/rainfallAreas.ts";
import type { Solid } from "../../../core/voxel/solids/solidTypes.ts";
import { isCustomRain } from "../blocks/customRain.ts";
import { cellSizeOf } from "../blocks/pieceCells.ts";
import type { ImportedModel, ImportedModelElement } from "../document/importedModel.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { modRains, orderedModRains, rainsOn, type RainSource } from "../rain/rainOrder.ts";
import type { BlockSolid } from "./blockSolids.ts";
import { type WriteBlockPiece, writeBlockPieces } from "./writeBlockPieces.ts";

/** What an element of the mod is a copy of. */
export interface PreviewAsset extends RainSource {
  /** The voxel piece of the game that it shows. Null when it is not a piece. */
  readonly piece: string | null;
}

export interface PreviewJob {
  /** The element of the mod. For blocks that are baked together, it is the first one. */
  readonly placementId: string;
  /** The piece of the game. For a piece made of blocks, it is only a name. */
  readonly piece: string;
  readonly placement: Placement;
  /** The size of the voxels, in metres. Null: the piece keeps its own. */
  readonly cellSize: number | null;
  /** The new material of each material that changes. */
  readonly materials: Readonly<Record<string, string>>;
  /** In the order in which they fall. */
  readonly rainfalls: readonly RainfallPaint[];
  /** The solids of a piece made of blocks, in its frame. */
  readonly solids?: readonly PreviewSolid[];
}

/** A solid. The triangles of its model are still in base 64, as in the session. */
export type PreviewSolid = Omit<Solid, "mesh"> & { readonly model?: readonly Pick<ImportedModelElement, "triangles" | "material">[] };

/** A piece made of blocks has no place of its own: each of its solids is already turned and stretched. */
const NOT_TURNED: Omit<Placement, "position"> = { rotation: [0, 0, 0], scale: [1, 1, 1] };
const BLOCK_PIECE_NAME = "WriteBlock";

export function previewJobs(
  placements: readonly ModPlacement[],
  assetOf: (placement: ModPlacement) => PreviewAsset | undefined,
  models: readonly ImportedModel[] = [],
): PreviewJob[] {
  const rains = orderedModRains(modRains(placements, assetOf));
  const gamePieces = placements.flatMap((placement) => {
    const piece = isCustomRain(placement) ? null : (assetOf(placement)?.piece ?? null);
    return piece === null ? [] : [jobOfGamePiece(placement, piece, rains)];
  });
  return [...gamePieces, ...writeBlockPieces(placements, models, rains).map((piece) => jobOfBlocks(piece, rains))];
}

function jobOfGamePiece(placement: ModPlacement, piece: string, rains: readonly RainfallPaint[]): PreviewJob {
  const { position, rotation, scale } = placement;
  return {
    placementId: placement.id,
    piece,
    placement: { position, rotation, scale },
    cellSize: cellSizeOf(placement),
    materials: placement.materials ?? {},
    rainfalls: rainsOn(placement, rains),
  };
}

function jobOfBlocks({ block, origin, solids }: WriteBlockPiece, rains: readonly RainfallPaint[]): PreviewJob {
  return {
    placementId: block.id,
    piece: BLOCK_PIECE_NAME,
    placement: { position: origin, ...NOT_TURNED },
    cellSize: cellSizeOf(block),
    materials: {},
    rainfalls: rainsOn(block, rains),
    solids: solids.map(previewSolidOf),
  };
}

function previewSolidOf({ model, ...solid }: BlockSolid): PreviewSolid {
  return model === undefined ? solid : { ...solid, model: model.elements.map(({ triangles, material }) => ({ triangles, material })) };
}
