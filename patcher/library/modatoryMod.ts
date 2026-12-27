/**
 * The modatory mod. The name is a play on words: a mod that is mandatory.
 *
 * It adds a tunnel OUT at the bottom of a map of the game. All the sublayer mods go under this tunnel. It comes with
 * the patcher, so nobody imports it. It is always the first of its map, and it cannot be moved.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { type BnzmapPackage, readBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { sha256Of } from "./libraryFiles.ts";

/** In the folder of the patcher, a hidden folder where a user can put another mandatory mod. */
export const MODATORY_FOLDER_NAME = "modatory";

export interface ModatoryMod extends Pick<BnzmapPackage, "patch" | "assets" | "preview"> {
  readonly sha256: string;
}

/** The first mod of the first folder that has one. Null when no folder has one. */
export function readModatoryMod(folders: readonly string[]): ModatoryMod | null {
  const path = folders.flatMap(modsIn)[0];
  if (path === undefined) {
    return null;
  }
  const bytes = readFileSync(path);
  const { patch, assets, preview } = readPackage(bytes, basename(path));
  if (!patch.risky) {
    throw new Error(`The modatory mod "${basename(path)}" is not risky: a modatory mod adds the OUT tunnel at the bottom of a game map.`);
  }
  return { patch, assets, preview, sha256: sha256Of(bytes) };
}

function readPackage(bytes: Uint8Array, name: string): BnzmapPackage {
  try {
    return readBnzmap(bytes);
  } catch (error: unknown) {
    throw new Error(`The modatory mod "${name}" cannot be read: ${errorMessage(error)}`);
  }
}

/** The paths of the mods of a folder, by name. */
function modsIn(folder: string): string[] {
  const names = existsSync(folder) ? readdirSync(folder) : [];
  return names
    .filter((name) => name.toLowerCase().endsWith(".bnzmap"))
    .sort()
    .map((name) => join(folder, name));
}
