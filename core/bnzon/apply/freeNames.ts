/**
 * Chooses names whose files have a free place in the resource size table.
 *
 * The game knows a file by a number, which is computed from its path. Two paths can have the same number by chance.
 * ⚠️ A new file must never take the number of another file, because the game would then give it the wrong room in the
 * memory. The author can do nothing about it, so the patcher takes another name.
 *
 * The other name is computed from the patch and from the first name. So the same mod always gets the same one.
 */

import { crc32 } from "node:zlib";
import { collidesWithExistingEntry, readResourceSizeTable, resourceKey, type ResourceSizeTable } from "../../formats/resourceSizeTable.ts";
import { RESOURCE_SIZE_TABLE_PATH } from "../../patcher/resourceSizes.ts";
import { nameMark } from "./modActorNames.ts";
import type { PatchRun } from "./patchRun.ts";

/** Two names in a row are almost never taken. The limit protects from a broken table. */
const MAX_NAMES = 16;

/** The numbers that a new file cannot have. */
export interface TakenNumbers {
  /** The table of the player's game, with the mods that are applied before. Null: the game has no table. */
  readonly table: ResourceSizeTable | null;
  /** The new files of the patch, by number. */
  readonly ours: Map<number, string>;
}

/** Gives `name`, or another one when a file of `pathsOf(name)` has the number of another file. */
export function freeName(run: PatchRun, name: string, pathsOf: (name: string) => readonly string[]): string {
  return makeWithFreeName(run, name, (tried) => tried, pathsOf);
}

/**
 * The same, for what must be made before its files are known. `pathsOf` gives the paths of its new files, and of its
 * new files inside the packs.
 */
export function makeWithFreeName<Made>(run: PatchRun, name: string, make: (name: string) => Made, pathsOf: (made: Made) => readonly string[]): Made {
  // A preview does not write the table.
  if (run.forPreview) {
    return make(name);
  }
  for (let attempt = 0; attempt < MAX_NAMES; attempt++) {
    const made = make(attempt === 0 ? name : `${name}_${nameMark(run, `${name}/${attempt}`)}`);
    const paths = pathsOf(made);
    // This name is not taken by chance. The caller refuses it, and says why.
    const isRealFile = paths.some((path) => run.source.has(path));
    if (isRealFile || takeNumbers(run, paths.map(resourceKey))) {
      return made;
    }
  }
  throw new Error(`no free place was found in the resource size table for "${name}".`);
}

/** Keeps the numbers of these files for the patch. False: one of them is taken, and nothing is kept. */
function takeNumbers(run: PatchRun, keys: readonly string[]): boolean {
  const { table, ours } = takenNumbers(run);
  const isTaken = (key: string): boolean => (table !== null && collidesWithExistingEntry(table, key)) || (ours.get(crc32(key)) ?? key) !== key;
  const numbers = new Map(keys.map((key) => [crc32(key), key]));
  if (keys.some(isTaken) || numbers.size < new Set(keys).size) {
    return false;
  }
  numbers.forEach((key, number) => ours.set(number, key));
  return true;
}

function takenNumbers(run: PatchRun): TakenNumbers {
  run.takenNumbers ??= {
    table: run.source.has(RESOURCE_SIZE_TABLE_PATH) ? readResourceSizeTable(run.source.readFile(RESOURCE_SIZE_TABLE_PATH)) : null,
    ours: new Map(),
  };
  return run.takenNumbers;
}
