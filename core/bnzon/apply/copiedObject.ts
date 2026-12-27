/**
 * Copies an object of the game into a map, with the objects that its links hold.
 *
 * The copy needs more than its place in the map: identifiers of its own, the settings of its cameras, and sometimes its
 * place in the save.
 */

import { vectorOf } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { addSaveEntriesLike, hasSaveMember } from "../../patcher/saveData/saveCases.ts";
import { geometryPathOf } from "../../voxel/files/voxelPieceFiles.ts";
import type { CopyObjectOperation } from "../bnzonTypes.ts";
import { removeAtPath, setAtPath } from "../fieldPath.ts";
import { asHash, objectIdOf } from "./bymlFields.ts";
import { copyCameras } from "./copiedCameras.ts";
import { movedCopy, turnedCopy } from "./copyPlacement.ts";
import { resolveNodes } from "./createdNodes.ts";
import { appendObject, describeScenarios, findObject, takeOutOfList } from "./mapObjects.ts";
import { nameCheckpoint } from "./messages.ts";
import { copiedNodeKey, type Renewal, type RenewedObject, renewIdentifiers, startRenewal } from "./newIdentifiers.ts";
import { collectIds, forEachLinkedObject } from "./objectLinks.ts";
import { usePalette } from "./palettes.ts";
import type { PatchRun } from "./patchRun.ts";

/** An object that was copied: as the game has it, and as the patch adds it. */
export interface CopiedObject extends RenewedObject {
  readonly copy: BymlHash;
}

export function copyObject(run: PatchRun, operation: CopyObjectOperation): void {
  const { fromMap, objectId, toMap, scenarios, toList } = operation;
  const original = findObject(run, fromMap, operation.fromScenario, operation.fromList, objectId);
  const renewal = startRenewal();
  const { copy, taken } = makeCopy(run, operation, original, renewal);
  const added = appendObject(run, toMap, scenarios, toList, copy, idsOfOtherObjects(run, copy, renewal));
  takeOutOfList(run, operation, taken);
  rememberGround(run, operation, copy);
  const copied = copiedObjects(copy, renewal);
  rememberCopies(run, operation, copied);
  const cameraCount = copyCameras(run, operation, original, copied);
  if (operation.saveData === true) {
    addOwnSaveCase(run, operation, original, copy);
  }
  const camerasText = cameraCount > 0 ? `; ${cameraCount} camera ticket(s) copied` : "";
  run.report.push(`${toMap}: copy of ${fromMap} ${objectId} added as ${objectIdOf(copy) ?? "?"} (${describeScenarios(added)}${camerasText}).`);
  if (operation.checkpointName !== undefined) {
    nameCheckpoint(run, copy, toMap, operation.checkpointName);
  }
}

/** The copy, with all its changes. `taken` are the objects of the patch that its links take, by identifier. */
function makeCopy(
  run: PatchRun,
  operation: CopyObjectOperation,
  original: BymlHash,
  renewal: Renewal,
): { readonly copy: BymlHash; readonly taken: ReadonlyMap<string, BymlHash> } {
  const { moveTo, turnY = 0, palette, toMap, scenarios } = operation;
  let copy = operation.remove.reduce((object, field) => asHash(removeAtPath(object, field)), original);
  if (palette !== undefined) {
    copy = asHash(setAtPath(copy, ["MaterialPresetKeyName"], usePalette(run, toMap, scenarios, palette)));
  }
  copy = renewIdentifiers(run, copy, operation, renewal);
  const unusedSeed = [...operation.linkIdSeeds.keys()].find((path) => !renewal.usedLinkSeeds.has(path));
  if (unusedSeed !== undefined) {
    throw new Error(`linkIdSeeds names "${unusedSeed}", but the copied object has no new linked object there.`);
  }
  if (moveTo !== null) {
    copy = movedCopy(copy, moveTo, operation, renewal.reused);
  }
  copy = operation.set.reduce((object, { field, value }) => asHash(setAtPath(object, field, resolveNodes(run, value))), copy);
  const taken = takenObjects(run, operation, copy);
  if (moveTo !== null && turnY !== 0) {
    copy = turnedCopy(copy, moveTo, turnY, new Set([...renewal.reused, ...taken.values()]));
  }
  return { copy, taken };
}

/** The objects of the patch that the links of the copy take (`CopyObjectOperation.takes`), by identifier. */
function takenObjects(run: PatchRun, { takes = [] }: CopyObjectOperation, copy: BymlHash): Map<string, BymlHash> {
  const seedById = new Map(takes.map((seed) => [computeUuid5(run.idNamespace, `${seed}/id`), seed]));
  const found = new Map<string, BymlHash>();
  forEachLinkedObject(copy, (node) => {
    const id = objectIdOf(node);
    if (id !== undefined && node !== copy && seedById.has(id) && run.createdNodes.has(id)) {
      found.set(id, node);
    }
  });
  const missing = [...seedById].find(([id]) => !found.has(id));
  if (missing !== undefined) {
    throw new Error(`"takes" names "${missing[1]}", which is not an object of this patch held in the copy's links.`);
  }
  return found;
}

/** The identifiers of the objects that the copy is linked to, but that other operations have added. */
function idsOfOtherObjects(run: PatchRun, copy: BymlHash, { reused }: Renewal): Set<string> {
  const ids = new Set<string>();
  forEachLinkedObject(copy, (node) => {
    if (node !== copy && run.createdNodes.has(objectIdOf(node) ?? "")) {
      collectIds(node, ids);
    }
  });
  reused.forEach((node) => collectIds(node, ids));
  return ids;
}

/**
 * Keeps the place of a copied piece of the ground. It may give a floor to the open exit of the sublayer
 * (`closeEmptyExit`).
 */
function rememberGround(run: PatchRun, { toList }: CopyObjectOperation, { entries }: BymlHash): void {
  const piece = entries.get("UnitConfigName");
  const position = vectorOf(entries.get("Translate"));
  if (run.exitStopper === null || toList !== "VoxelObjList" || typeof piece !== "string" || position === undefined || !run.source.has(geometryPathOf(piece))) {
    return;
  }
  const rotation = vectorOf(entries.get("Rotate")) ?? [0, 0, 0];
  const scale = vectorOf(entries.get("Scale")) ?? [1, 1, 1];
  run.copiedGround.push({ piece, placement: { position, rotation, scale } });
}

/**
 * The copy and the linked objects that were copied with it. The changes of the patch may have taken some of them out.
 */
function copiedObjects(copy: BymlHash, { renewed }: Renewal): CopiedObject[] {
  const nodeById = new Map<string, BymlHash>();
  forEachLinkedObject(copy, (node) => nodeById.set(objectIdOf(node) ?? "", node));
  return renewed.flatMap((object) => {
    const node = nodeById.get(object.newId);
    return node === undefined ? [] : [{ ...object, copy: node }];
  });
}

/** The next operations can link to the copied objects. */
function rememberCopies(run: PatchRun, { fromMap, toMap }: CopyObjectOperation, copied: readonly CopiedObject[]): void {
  for (const { originalId, newId, copy } of copied) {
    run.createdNodes.set(newId, copy);
    if (fromMap !== toMap) {
      run.copiedNodes.set(copiedNodeKey(fromMap, originalId), copy);
    }
  }
}

/** Gives the copy its own case in the save. The case has the name of the identifier that the original's case has. */
function addOwnSaveCase(run: PatchRun, { objectId, idSeed }: CopyObjectOperation, original: BymlHash, copy: BymlHash): void {
  for (const field of ["Id", "Guid"]) {
    const modelName = original.entries.get(field);
    const newName = copy.entries.get(field);
    if (typeof modelName === "string" && typeof newName === "string" && hasSaveMember(run.dataFiles, run.source, modelName)) {
      run.report.push(addSaveEntriesLike(run.dataFiles, run.source, { modelName, newName, hashSeed: `${run.idNamespace}/${idSeed}` }));
      return;
    }
  }
  throw new Error(`"saveData": the save data list has no case for ${objectId} (by its Id or its Guid).`);
}
