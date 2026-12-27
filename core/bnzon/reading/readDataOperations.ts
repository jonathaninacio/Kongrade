/**
 * Reads the operations that change the data files of the game, or that make a map load more files.
 */

import type { JsonObject } from "../../formats/json.ts";
import { requireJsonObject } from "../../formats/readJson.ts";
import type { AddPreloadEntriesOperation, AppendDataEntryOperation, SetDataValueOperation } from "../bnzonTypes.ts";
import type { UseEnvEffectOperation, UseEnvironmentProfileOperation } from "../moodTypes.ts";
import {
  ifGiven,
  parseFieldPath,
  type PatchContext,
  readChangedMap,
  readChanges,
  readScenarios,
  readTextList,
  requireSafePath,
  requireStageName,
  requireText,
  requireValue,
} from "./readField.ts";
import { readMoodChanges, requireEnvEffectName, requireMoodName } from "./readMood.ts";

/** Files that the patcher writes itself. A patch changes them with other operations. */
const FILES_OF_THE_PATCHER = [/^StageData\//, /^SystemData\/PreLoadList\//, /^System\/Resource\/ResourceSizeTable\./];

export function readSetDataValue(json: JsonObject, where: string): SetDataValueOperation {
  const { isNew } = json;
  if (isNew !== undefined && isNew !== true) {
    throw new Error(`${where}.isNew can only be true (the field must not exist yet).`);
  }
  if ((isNew === true) === (json["expected"] !== undefined)) {
    throw new Error(`${where} needs either "expected" (the value before the change) or "isNew": true.`);
  }
  return {
    operation: "setDataValue",
    ...readDataFile(json, where),
    field: parseFieldPath(requireText(json, "field", where), `${where}.field`),
    expected: isNew === true ? null : requireValue(json, "expected", where),
    value: requireValue(json, "value", where),
  };
}

export function readAppendDataEntry(json: JsonObject, where: string): AppendDataEntryOperation {
  const shape = 'an object { "<field>": <value> } that picks the entry to copy';
  const wanted = requireJsonObject(json["copyWhere"], `${where}.copyWhere`, shape);
  if (Object.keys(wanted).length === 0) {
    throw new Error(`${where}.copyWhere must be ${shape}.`);
  }
  return {
    operation: "appendDataEntry",
    ...readDataFile(json, where),
    list: parseFieldPath(requireText(json, "list", where), `${where}.list`),
    copyWhere: new Map(Object.keys(wanted).map((key) => [key, requireValue(wanted, key, `${where}.copyWhere`)])),
    set: readChanges(json, "set", where),
  };
}

export function readAddPreloadEntries(json: JsonObject, where: string, context: PatchContext): AddPreloadEntriesOperation {
  const entries = readTextList(json, "entries", where);
  if (entries.length === 0) {
    throw new Error(`${where}.entries must list at least one game path.`);
  }
  entries.forEach((entry, index) => requireSafePath({ entry }, "entry", `${where}.entries[${index}]`));
  return { operation: "addPreloadEntries", map: readChangedMap(json, "map", where, context), scenarios: readScenarios(json, where, context), entries };
}

export function readUseEnvironmentProfile(json: JsonObject, where: string): UseEnvironmentProfileOperation {
  return {
    operation: "useEnvironmentProfile",
    environment: requireMoodName(json, "environment", where),
    name: requireMoodName(json, "name", where),
    fromEnvironment: requireMoodName(json, "fromEnvironment", where),
    profile: requireMoodName(json, "profile", where),
    ...readMoodChanges(json, where),
  };
}

export function readUseEnvEffect(json: JsonObject, where: string): UseEnvEffectOperation {
  return { operation: "useEnvEffect", map: requireStageName(json, "map", where), effect: requireEnvEffectName(json, "effect", where) };
}

function readDataFile(object: JsonObject, where: string): { readonly file: string; readonly member: string | null } {
  const file = requireSafePath(object, "file", where);
  if (FILES_OF_THE_PATCHER.some((pattern) => pattern.test(file))) {
    throw new Error(
      `${where}.file "${file}" is written by the patcher itself (maps, preload lists, size table): use the map ` +
        "operations instead.",
    );
  }
  return { file, member: ifGiven(object, "member", () => requireSafePath(object, "member", where)) ?? null };
}
