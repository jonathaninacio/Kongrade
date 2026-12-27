/**
 * Finds, adds, changes and removes the objects of the maps.
 *
 * A map has several scenarios, and each scenario has its own lists of objects. A scenario is numbered from 1, as in the
 * game.
 */

import { isDeepStrictEqual } from "node:util";
import { listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { type BymlArray, type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { openStageMap, type StageMap } from "../../maps/stageMapFile.ts";
import type { AddObjectOperation, CopyObjectOperation, RemoveObjectOperation, ScenarioSelection, SetFieldOperation } from "../bnzonTypes.ts";
import { getAtPath, setAtPath } from "../fieldPath.ts";
import { asHash, objectIdOf, show } from "./bymlFields.ts";
import { collectIds } from "./objectLinks.ts";
import type { PatchRun } from "./patchRun.ts";

export function listOf(scenario: BymlHash, listName: string): BymlArray | undefined {
  const list = scenario.entries.get(listName);
  return isBymlArray(list) ? list : undefined;
}

export function withList(scenario: BymlHash, listName: string, items: readonly BymlValue[]): BymlHash {
  return withFields(scenario, [[listName, listValue(items)]]);
}

/** Such as "scenarios 1, 3", for the report. */
export function describeScenarios(numbers: readonly number[]): string {
  return `${numbers.length === 1 ? "scenario" : "scenarios"} ${numbers.join(", ")}`;
}

/** A map, with the changes made so far. */
export function stageMapOf(run: PatchRun, stageName: string): StageMap {
  const open = run.openMaps.get(stageName);
  if (open !== undefined) {
    return open;
  }
  const stageMap = openStageMap(run.source, stageName);
  run.openMaps.set(stageName, stageMap);
  return stageMap;
}

export function replaceScenarios(run: PatchRun, stageName: string, scenarios: BymlHash[]): void {
  if (stageName !== run.patchMap) {
    throw new Error(`this patch only changes the map "${run.patchMap}"; it cannot change "${stageName}".`);
  }
  run.openMaps.set(stageName, { ...stageMapOf(run, stageName), scenarios });
  run.changedMaps.add(stageName);
}

/** The positions of the selected scenarios in the list of the map. They start at 0. */
export function selectedPositions(run: PatchRun, stageName: string, selection: ScenarioSelection): Set<number> {
  const count = stageMapOf(run, stageName).scenarios.length;
  if (selection === "all") {
    return new Set(Array.from({ length: count }, (_, position) => position));
  }
  const missing = selection.find((number) => number > count);
  if (missing !== undefined) {
    throw new Error(`map "${stageName}" has ${count} scenario(s); scenario ${missing} does not exist.`);
  }
  return new Set(selection.map((number) => number - 1));
}

/** Where an object is, in the maps. */
type ObjectPlace = Pick<SetFieldOperation, "map" | "scenarios" | "list" | "objectId">;

/**
 * Changes a list in the selected scenarios. `change` gives the new items, or `undefined` to leave the list as it is.
 * The result is the numbers of the scenarios where the list changed.
 */
function changeLists(
  run: PatchRun,
  { map, scenarios: selection, list: listName }: Pick<ObjectPlace, "map" | "scenarios" | "list">,
  change: (items: readonly BymlValue[], scenario: BymlHash) => readonly BymlValue[] | undefined,
): number[] {
  const selected = selectedPositions(run, map, selection);
  const changedNumbers: number[] = [];
  const scenarios = stageMapOf(run, map).scenarios.map((scenario, position) => {
    const list = selected.has(position) ? listOf(scenario, listName) : undefined;
    const items = list === undefined ? undefined : change(list.items, scenario);
    if (items === undefined) {
      return scenario;
    }
    changedNumbers.push(position + 1);
    return withList(scenario, listName, items);
  });
  if (changedNumbers.length > 0) {
    replaceScenarios(run, map, scenarios);
  }
  return changedNumbers;
}

/**
 * Changes an object in the selected scenarios. `change` gives null to remove it. The result is the numbers of the
 * scenarios that have it.
 */
function changeObject(run: PatchRun, place: ObjectPlace, change: (object: BymlHash) => BymlHash | null): number[] {
  const { map, scenarios, list, objectId } = place;
  const isObject = (item: BymlValue): item is BymlHash => isBymlHash(item) && objectIdOf(item) === objectId;
  const changedNumbers = changeLists(run, place, (items) => {
    if (!items.some(isObject)) {
      return undefined;
    }
    return items.flatMap((item) => {
      const changed = isObject(item) ? change(item) : item;
      return changed === null ? [] : [changed];
    });
  });
  if (changedNumbers.length === 0) {
    const where = scenarios === "all" ? "" : ` in ${describeScenarios(scenarios)}`;
    throw new Error(`map "${map}" has no object with Id "${objectId}" in its list "${list}"${where}.`);
  }
  return changedNumbers;
}

export function setField(run: PatchRun, operation: SetFieldOperation): void {
  const { map, objectId, field, value, expected } = operation;
  const fieldText = field.join(".");
  const changed = changeObject(run, operation, (object) => {
    const current = getAtPath(object, field);
    if (!isDeepStrictEqual(current, expected)) {
      throw new Error(
        `the field "${fieldText}" of object "${objectId}" is ${show(current)}, but the patch expected ` +
          `${show(expected)}. The game or another patch changed it: this patch is not applied.`,
      );
    }
    return asHash(setAtPath(object, field, value));
  });
  run.report.push(`${map}: ${fieldText} of ${objectId} changed (${describeScenarios(changed)}).`);
}

export function removeObject(run: PatchRun, operation: RemoveObjectOperation): void {
  const removed = changeObject(run, operation, () => null);
  run.report.push(`${operation.map}: ${operation.objectId} removed (${describeScenarios(removed)}).`);
}

/**
 * Adds an object to the selected scenarios that have the list. The result is the numbers of these scenarios.
 *
 * The identifiers of the object must be new. `linkedIds` are the ones of the objects that it is linked to and that the
 * map already has.
 */
export function appendObject(
  run: PatchRun,
  stageName: string,
  selection: ScenarioSelection,
  listName: string,
  object: BymlHash,
  linkedIds: ReadonlySet<string> = new Set(),
): number[] {
  const newIds = [...idsIn(object)].filter((id) => !linkedIds.has(id));
  const added = changeLists(run, { map: stageName, scenarios: selection, list: listName }, (items, scenario) => {
    const existing = idsIn(scenario);
    const clash = newIds.find((id) => existing.has(id));
    if (clash !== undefined) {
      throw new Error(`the identifier "${clash}" already exists in map "${stageName}".`);
    }
    return [...items, object];
  });
  if (added.length === 0) {
    throw new Error(`map "${stageName}" has no list "${listName}" in the selected scenarios.`);
  }
  return added;
}

function idsIn(value: BymlValue): Set<string> {
  const ids = new Set<string>();
  collectIds(value, ids);
  return ids;
}

export function addObject(run: PatchRun, { map, scenarios, list, object }: AddObjectOperation): void {
  const added = appendObject(run, map, scenarios, list, object);
  run.report.push(`${map}: object ${objectIdOf(object) ?? "(no Id)"} added (${describeScenarios(added)}).`);
}

/** Removes from the list of the map the objects that a copy now holds in its links. `taken` has them by identifier. */
export function takeOutOfList(run: PatchRun, { toMap, toList, scenarios }: CopyObjectOperation, taken: ReadonlyMap<string, BymlHash>): void {
  if (taken.size > 0) {
    changeLists(run, { map: toMap, scenarios, list: toList }, (items) => items.filter((item) => !taken.has(objectIdOf(item) ?? "")));
  }
}

/** Finds an object in the scenario `fromScenario`. With null, it is the first scenario that has the object. */
export function findObject(run: PatchRun, stageName: string, fromScenario: number | null, listName: string, objectId: string): BymlHash {
  const searched = selectedPositions(run, stageName, fromScenario === null ? "all" : [fromScenario]);
  for (const position of searched) {
    const scenario = stageMapOf(run, stageName).scenarios[position];
    const found = scenario === undefined ? undefined : listOf(scenario, listName)?.items.find((item) => objectIdOf(item) === objectId);
    if (isBymlHash(found)) {
      return found;
    }
  }
  throw new Error(`map "${stageName}" has no object with Id "${objectId}" in its list "${listName}".`);
}
