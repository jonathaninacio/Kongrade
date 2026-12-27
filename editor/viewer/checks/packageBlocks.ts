/**
 * Finds the Write blocks of a package that have no ground left. The patcher makes nothing of them.
 */

import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { emptyPieceReason, hasSmallestCells, safeBallSize } from "../../../core/voxel/solids/emptySolids.ts";
import { solidsWithMeshes } from "../../../core/voxel/solids/readSolidModels.ts";
import { elementOfSolidSeed } from "../export/exportNames.ts";
import { labelInComment } from "../export/writeBlockComment.ts";
import type { ExportPackage } from "../package/exportPackage.ts";
import type { ExportCheck } from "./exportCheckTypes.ts";

export function emptyBlockChecks({ patchText, assets }: Pick<ExportPackage, "patchText" | "assets">): ExportCheck[] {
  return parseBnzon(patchText).operations.flatMap((operation): ExportCheck[] => {
    if (operation.operation !== "addVoxelPiece" || operation.source.kind !== "solids") {
      return [];
    }
    const { solids, cellSize } = operation.source;
    const reason = emptyPieceReason(solidsWithMeshes(solids, assets, operation.name), cellSize);
    if (reason === null) {
      return [];
    }
    const block = { level: "warning", id: elementOfSolidSeed(operation.idSeed), label: labelInComment(operation.comment) ?? operation.name } as const;
    return reason === "erased"
      ? [{ kind: "erasedBlock", ...block }]
      : [{ kind: "tooSmallBlock", ...block, cellSize, safeSize: safeBallSize(cellSize), smallestCells: hasSmallestCells(cellSize) }];
  });
}
