/**
 * The preload lists of the game: the files that it loads before a scenario starts. Each scenario of a map has one.
 *
 * An object whose files are not in the list does not show.
 */

import { listValue } from "../../formats/byml/bymlEdits.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { isBymlArray } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import type { AddPreloadEntriesOperation } from "../bnzonTypes.ts";
import { objectIdOf } from "./bymlFields.ts";
import { describeScenarios, listOf, selectedPositions, stageMapOf } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";

/** The name of the list of a scenario. */
export function preloadListName(map: string, scenarioNumber: number): string {
  return `${map}_${scenarioNumber}`;
}

/** Asks for more lines in a list. They are written when the whole patch is applied. */
export function addPreloadLines(run: PatchRun, listName: string, lines: readonly string[]): void {
  run.preloadAdditions.set(listName, [...(run.preloadAdditions.get(listName) ?? []), ...lines]);
}

/** Asks for more lines in the list of each scenario that has this object. */
export function addPreloadLinesWith(run: PatchRun, map: string, objectId: string, lines: readonly string[]): void {
  stageMapOf(run, map).scenarios.forEach((scenario, position) => {
    if (listOf(scenario, "ObjectList")?.items.some((item) => objectIdOf(item) === objectId) === true) {
      addPreloadLines(run, preloadListName(map, position + 1), lines);
    }
  });
}

export function addPreloadEntries(run: PatchRun, { map, scenarios, entries }: AddPreloadEntriesOperation): void {
  const isFile = (path: string): boolean => run.source.has(path) || run.newFiles.has(path);
  const unknown = entries.find((entry) => !isFile(entry) && !isFile(`${entry}.zs`));
  if (unknown !== undefined) {
    throw new Error(`the preload entry "${unknown}" is not a file of the game or of this patch.`);
  }
  const numbers = [...selectedPositions(run, map, scenarios)].map((position) => position + 1);
  numbers.forEach((number) => addPreloadLines(run, preloadListName(map, number), entries));
  run.report.push(`${map}: ${entries.length} preload line(s) added (${describeScenarios(numbers)}).`);
}

/** A list with its new lines. */
export interface ExtendedPreloadList {
  readonly data: Uint8Array;
  /** How many lines it did not have before. */
  readonly added: number;
}

export function extendPreloadList(run: PatchRun, gamePath: string, additions: readonly string[]): ExtendedPreloadList {
  if (!run.source.has(gamePath)) {
    throw new Error(`the game has no preload list "${gamePath}", which a new piece needs.`);
  }
  const original = run.source.readFile(gamePath);
  const { root, endianness, version } = readByml(original);
  if (root === null || !isBymlArray(root) || !root.items.every((item) => typeof item === "string")) {
    throw new Error(`the preload list "${gamePath}" is not a list of paths.`);
  }
  if (Buffer.compare(writeByml(root, { endianness, version }), original) !== 0) {
    throw new Error(`the preload list "${gamePath}" cannot be rewritten without changes; it is not patched.`);
  }
  // Two operations can need the same file.
  const lines = new Set(additions.filter((line) => !root.items.includes(line)));
  return { data: writeByml(listValue([...root.items, ...lines]), { endianness, version }), added: lines.size };
}
