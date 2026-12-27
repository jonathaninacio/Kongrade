/**
 * Copies a switch of the game, with what the save keeps of it.
 *
 * The copy is not in the map yet: the next operations of the patch link their objects to it.
 */

import { fieldOf, listValue } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { addSaveEntriesLike, KEPT_RESET_TYPE } from "../../patcher/saveData/saveCases.ts";
import type { CopySwitchOperation } from "../bnzonTypes.ts";
import { getAtPath, setAtPath } from "../fieldPath.ts";
import { asHash } from "./bymlFields.ts";
import { findObject } from "./mapObjects.ts";
import { renewGuidUInt64 } from "./newIdentifiers.ts";
import type { PatchRun } from "./patchRun.ts";

/** The kind of the switches that the save keeps. */
const SAVED_SWITCH = "StageSwitchSave";

export function copySwitch(run: PatchRun, operation: CopySwitchOperation): void {
  const { map, fromMap, idSeed } = operation;
  const original = findSwitch(run, operation);
  const newId = computeUuid5(run.idNamespace, `${idSeed}/id`);
  if (run.createdNodes.has(newId)) {
    throw new Error(`the patch already created an object with the seed "${idSeed}".`);
  }
  const guid = computeUuid5(run.idNamespace, `${idSeed}/guid`);
  const entries = new Map<string, BymlValue>([
    ...original.entries,
    ["Id", newId],
    ["Guid", guid],
    ["PreviousIds", listValue([guid])],
    ["PlacementFileName", map],
  ]);
  renewGuidUInt64(entries, run.idNamespace, idSeed);
  const copy = operation.set.reduce<BymlHash>((made, { field, value }) => asHash(setAtPath(made, field, value)), { kind: "hash", entries });
  if (operation.savedAsBananaCollected !== null) {
    run.switchesOnBananas.push({ modelGuid: savedSwitchGuid(original, "savedAs"), switchGuid: guid, bananaSeed: operation.savedAsBananaCollected });
  }
  if (operation.saveData) {
    const modelName = savedSwitchGuid(original, "saveData");
    const resetType = operation.saveKept ? KEPT_RESET_TYPE : undefined;
    run.report.push(addSaveEntriesLike(run.dataFiles, run.source, { modelName, newName: guid, hashSeed: `${run.idNamespace}/${idSeed}`, resetType }));
  }
  run.createdNodes.set(newId, copy);
  run.report.push(`${map}: switch ${String(original.entries.get("UnitConfigName"))} ${newId} prepared (copy of a switch of ${fromMap}).`);
}

/** The switch of the game that the operation names: it is in a link of an object. */
function findSwitch(run: PatchRun, { fromMap, fromList, objectId, link }: CopySwitchOperation): BymlHash {
  const found = getAtPath(findObject(run, fromMap, null, fromList, objectId), link);
  const kind = fieldOf(found, "UnitConfigName");
  if (!isBymlHash(found) || (kind !== "StageSwitch" && kind !== SAVED_SWITCH)) {
    throw new Error(`"${link.join(".")}" of "${objectId}" is not a switch (StageSwitch or StageSwitchSave).`);
  }
  const links = found.entries.get("Links");
  if (isBymlHash(links) && links.entries.size > 0) {
    throw new Error("this switch has links of its own; only plain switches can be copied.");
  }
  return found;
}

/** The Guid of a saved switch. `field` is the field of the patch that needs one. */
function savedSwitchGuid({ entries }: BymlHash, field: string): string {
  const guid = entries.get("Guid");
  if (entries.get("UnitConfigName") !== SAVED_SWITCH || typeof guid !== "string") {
    throw new Error(`${field} needs a saved switch (StageSwitchSave) with a Guid.`);
  }
  return guid;
}
