/**
 * Makes the voxels of a new piece, from what the patch says it is made of.
 */

import { readStl } from "../../formats/stl.ts";
import { affineOf, applyAffine, type Placement } from "../../geometry/affine.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { inPositiveFrame } from "../../voxel/files/clippingBox.ts";
import { cellSizeOf } from "../../voxel/files/partsTypes.ts";
import { buildShapedPieceArchives, type PieceVoxelArchives } from "../../voxel/files/pieceArchives.ts";
import { readPieceAssets } from "../../voxel/files/pieceAssets.ts";
import { buildMeshPiece } from "../../voxel/models/buildMeshPiece.ts";
import { withPieceMaterials } from "../../voxel/pieces/changePiece.ts";
import { readGamePieceVoxels } from "../../voxel/pieces/gamePiece.ts";
import { hasGroundInTube } from "../../voxel/pieces/groundInTube.ts";
import { resamplePiece } from "../../voxel/pieces/resamplePiece.ts";
import type { RainfallPaint } from "../../voxel/rain/rainfallAreas.ts";
import { paintRainfalls, type PaintReport } from "../../voxel/rain/rainfallPaint.ts";
import { buildShapedPiece } from "../../voxel/shapes.ts";
import { buildSolidPiece } from "../../voxel/solids/buildSolidPiece.ts";
import { hasSmallestCells, safeBallSize, writesHoldNoCell } from "../../voxel/solids/emptySolids.ts";
import { solidsWithMeshes } from "../../voxel/solids/readSolidModels.ts";
import type { Solid } from "../../voxel/solids/solidTypes.ts";
import { holdsNothing, type VoxelPiece } from "../../voxel/voxelPiece.ts";
import type { AddVoxelPieceOperation, AssetSource, DerivedSource, ModelSource, ShapesSource, SolidsSource } from "../voxelPieceTypes.ts";
import type { PatchRun } from "./patchRun.ts";

/** The voxels of a piece, ready for its files. */
export interface MadePiece {
  readonly archives: PieceVoxelArchives;
  /** Where 0, 0, 0 of the piece goes in the map. */
  readonly position: Vector3;
  /** How it was made, for the report. */
  readonly made: string;
}

/** The operation, with the kind of source that is being made. */
type PieceFrom<Source> = AddVoxelPieceOperation & { readonly source: Source };

/**
 * Makes the voxels of a piece. It gives null when nothing is left of it, and the report then says why.
 *
 * `nameInAssets` is the name that the piece has in the files of the mod.
 */
export function makePieceVoxels(run: PatchRun, operation: AddVoxelPieceOperation, nameInAssets: string): MadePiece | null {
  const { source } = operation;
  switch (source.kind) {
    case "shapes":
      return fromShapes(run, { ...operation, source });
    case "derived":
      return fromGamePiece(run, { ...operation, source });
    case "solids":
      return fromSolids(run, { ...operation, source });
    case "model":
      return fromModels(run, { ...operation, source });
    case "asset":
      return fromAssets(run, { ...operation, source }, nameInAssets);
  }
}

/** The open exit of the sublayer needs no floor of its own once a piece has ground in it. */
export function lookForGround(run: PatchRun, piece: VoxelPiece, placement: Placement): void {
  if (run.exitStopper !== null && hasGroundInTube(piece, placement, run.exitStopper.tube)) {
    run.exitStopper = null;
  }
}

/** The archives of a built piece. A large piece moves in its own frame, and its position changes with it. */
function placedArchives(
  run: PatchRun,
  { name, position }: AddVoxelPieceOperation,
  built: VoxelPiece,
  { rotation, scale }: Omit<Placement, "position">,
): Pick<MadePiece, "archives" | "position"> {
  const toWorld = affineOf({ position: [0, 0, 0], rotation, scale });
  const fitted = inPositiveFrame(built, position, (point) => applyAffine(toWorld, point));
  lookForGround(run, fitted.piece, { position: fitted.position, rotation, scale });
  return { archives: buildShapedPieceArchives(name, fitted.piece), position: fitted.position };
}

function gridText({ grid }: VoxelPiece): string {
  return `grid ${grid.size.join("×")}`;
}

function materialsText({ cellsByMaterial }: VoxelPiece): string {
  return [...cellsByMaterial.keys()].join(", ");
}

function rainsText(rainfalls: readonly RainfallPaint[], { drops, hits }: PaintReport): string {
  return `${rainfalls.length} rain(s) painted (${hits} of ${drops} drops on it)`;
}

function fromShapes(run: PatchRun, operation: PieceFrom<ShapesSource>): MadePiece {
  const { source, partsType, rotationY } = operation;
  const piece = buildShapedPiece(source.shapes, cellSizeOf(partsType));
  const placed = placedArchives(run, operation, piece, { rotation: [0, rotationY, 0], scale: [1, 1, 1] });
  return { ...placed, made: `${source.shapes.length} shape(s), ${gridText(piece)}, ${materialsText(piece)}` };
}

function fromGamePiece(run: PatchRun, { name, position, source }: PieceFrom<DerivedSource>): MadePiece {
  const { piece: gamePiece, rotation, scale, cellSize, materials, rainfalls } = source;
  const placement = { position, rotation, scale };
  const voxels = readGamePieceVoxels(run.source, gamePiece);
  const changed = withPieceMaterials(cellSize === null ? voxels : resamplePiece(voxels, cellSize), materials);
  const { piece, report } = paintRainfalls(changed, placement, rainfalls);
  lookForGround(run, piece, placement);
  const cellsText = cellSize === null ? "" : ` on cells of ${cellSize} m`;
  const changes = Object.entries(materials).map(([from, into]) => `${from} → ${into}`);
  const changesText = changes.length === 0 ? "" : ` (materials ${changes.join(", ")})`;
  return {
    archives: buildShapedPieceArchives(name, piece),
    position,
    made: `derived from ${gamePiece}${cellsText}${changesText}, ${rainsText(rainfalls, report)}, ${materialsText(piece)}`,
  };
}

function fromSolids(run: PatchRun, operation: PieceFrom<SolidsSource>): MadePiece | null {
  const { source, map, name, comment, idSeed, position } = operation;
  const { rotation, scale, cellSize, rainfalls } = source;
  const solids = solidsWithMeshes(source.solids, run.assets, name);
  const built = buildSolidPiece(solids, cellSize);
  // ⚠️ The game stops while it loads the map when a piece that breaks is empty. So an empty piece is left out.
  if (holdsNothing(built)) {
    run.warnings.push(`${map}: voxel piece ${name} (${comment ?? idSeed}) is left out: ${emptyText(solids, cellSize)}`);
    return null;
  }
  const { piece, report } = paintRainfalls(built, { position, rotation, scale }, rainfalls);
  const writes = solids.filter(({ effect }) => effect === "write").length;
  return {
    ...placedArchives(run, operation, piece, { rotation, scale }),
    made:
      `made from ${writes} Write and ${solids.length - writes} Erase/Dig solid(s) on cells of ${cellSize} m, ` +
      `${gridText(piece)}, ${rainsText(rainfalls, report)}, ${materialsText(piece)}`,
  };
}

/** Why nothing is left of these blocks, and what the author can do. */
function emptyText(solids: readonly Solid[], cellSize: number): string {
  if (!writesHoldNoCell(solids, cellSize)) {
    return "the blocks that erase take all of it away.";
  }
  const advice = hasSmallestCells(cellSize) ? `; cells of ${cellSize} m are the smallest.` : ", or give it smaller cells.";
  return (
    `it is too small for its cells of ${cellSize} m, so it holds none of them. ` +
    `Make it bigger (a ball ${safeBallSize(cellSize)} m across always holds a cell)${advice}`
  );
}

function fromModels(run: PatchRun, operation: PieceFrom<ModelSource>): MadePiece {
  const { source, name, position } = operation;
  const { elements, rotation, scale, cellSize, rainfalls } = source;
  const meshes = elements.map(({ file, material }) => ({ triangles: readStl(assetOf(run, name, file)), material }));
  const { piece, report } = paintRainfalls(buildMeshPiece(meshes, cellSize), { position, rotation, scale }, rainfalls);
  return {
    ...placedArchives(run, operation, piece, { rotation, scale }),
    made: `made from ${elements.length} model(s) on cells of ${cellSize} m, ${gridText(piece)}, ${rainsText(rainfalls, report)}, ${materialsText(piece)}`,
  };
}

function fromAssets(run: PatchRun, { name, position, source }: PieceFrom<AssetSource>, nameInAssets: string): MadePiece {
  const archives = readPieceAssets(nameInAssets, assetOf(run, name, source.geometry), assetOf(run, name, source.voxelData), name);
  // Nobody looks at its cells here, so it counts as ground: the exit gets no floor.
  run.exitStopper = null;
  return { archives, position, made: "from the package's files" };
}

/** A file that comes with the mod. */
function assetOf(run: PatchRun, pieceName: string, file: string): Uint8Array {
  const bytes = run.assets.get(file);
  if (bytes === undefined) {
    throw new Error(`the package has no asset "${file}" for piece "${pieceName}".`);
  }
  return bytes;
}
