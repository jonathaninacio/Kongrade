/**
 * Adds the voxel pieces of a mod: their files, and their object in the map.
 */

import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import { cellSizeOf } from "../../voxel/files/partsTypes.ts";
import { buildPieceGameFiles, geometryPathOf, newPathsOfPiece, type PieceGameFiles, voxelDataPathOf } from "../../voxel/files/voxelPieceFiles.ts";
import { readGamePieceVoxels } from "../../voxel/pieces/gamePiece.ts";
import { setAtPath } from "../fieldPath.ts";
import type { AddVoxelPieceOperation } from "../voxelPieceTypes.ts";
import { asHash, objectIdOf } from "./bymlFields.ts";
import { resolveNodes } from "./createdNodes.ts";
import { freeName } from "./freeNames.ts";
import { appendObject, describeScenarios } from "./mapObjects.ts";
import { collectIds } from "./objectLinks.ts";
import { usePalette } from "./palettes.ts";
import type { PatchRun } from "./patchRun.ts";
import { makePieceObject, pieceModelOf } from "./pieceObject.ts";
import { lookForGround, makePieceVoxels } from "./pieceVoxels.ts";
import { addPreloadLines, preloadListName } from "./preloads.ts";

export function addVoxelPiece(run: PatchRun, written: AddVoxelPieceOperation): void {
  const { map, source, partsType } = written;
  cellSizeOf(partsType); // It refuses an unknown type before anything is made.
  checkNewName(run, written.name);
  const name = freeName(run, written.name, newPathsOfPiece);
  const operation = { ...written, name };
  const model = pieceModelOf(run, operation);
  const voxels = makePieceVoxels(run, operation, written.name);
  if (voxels === null) {
    return;
  }
  const isDerived = source.kind === "derived";
  const files = buildPieceGameFiles(run.source, {
    name,
    archives: voxels.archives,
    partsType,
    baseActor: isDerived ? source.piece : model.actor,
    isDerived,
    removeActorDecor: operation.removeActorDecor === true,
  });
  addFiles(run, files);
  const object = makePieceObject(run, model, operation, voxels.position, files.actorName);
  const added = placeObject(run, operation, object);
  added.forEach((scenarioNumber) => addPreloadLines(run, preloadListName(map, scenarioNumber), files.preloadPaths));
  run.report.push(`${map}: voxel piece ${name} added (${describeScenarios(added)}; ${voxels.made}).`);
}

function checkNewName(run: PatchRun, name: string): void {
  const taken = [geometryPathOf(name), voxelDataPathOf(name)].find((path) => run.source.has(path) || run.newFiles.has(path));
  if (taken !== undefined) {
    throw new Error(`a piece named "${name}" already exists ("${taken}"); choose another name.`);
  }
}

function addFiles(run: PatchRun, { files, sizeTemplates, packMemberTemplates }: PieceGameFiles): void {
  files.forEach((data, path) => run.newFiles.set(path, data));
  sizeTemplates.forEach((template, path) => run.sizeTemplates.set(path, template));
  packMemberTemplates.forEach((template, member) => run.packMemberTemplates.set(member, template));
}

/** Puts the piece in the map, with the last changes that the patch asks for. Gives the numbers of its scenarios. */
function placeObject(run: PatchRun, { map, scenarios, palette, set, objectModel }: AddVoxelPieceOperation, object: BymlHash): number[] {
  const linkedIds = new Set<string>();
  let placed = object;
  if (palette !== undefined) {
    placed = asHash(setAtPath(placed, ["MaterialPresetKeyName"], usePalette(run, map, scenarios, palette)));
  }
  for (const { field, value } of set) {
    const resolved = resolveNodes(run, value);
    collectIds(resolved, linkedIds);
    placed = asHash(setAtPath(placed, field, resolved));
  }
  const id = objectIdOf(placed);
  if (id !== undefined) {
    linkedIds.delete(id);
    // The next operations can link to it.
    run.createdNodes.set(id, placed);
  }
  return appendObject(run, map, scenarios, objectModel === null ? "VoxelObjList" : "ObjectList", placed, linkedIds);
}

/**
 * Closes the open exit of the sublayer when nothing gives it a floor.
 *
 * It first looks at the pieces of the game that the mod copied. Reading them is slow, so it is only done here, at the
 * end.
 */
export function closeEmptyExit(run: PatchRun): void {
  for (const { piece, placement } of run.copiedGround) {
    if (run.exitStopper === null) {
      return;
    }
    lookForGround(run, readGamePieceVoxels(run.source, piece), placement);
  }
  if (run.exitStopper !== null) {
    addVoxelPiece(run, run.exitStopper.piece);
  }
}
