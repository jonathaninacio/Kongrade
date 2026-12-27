/**
 * Writes the "mods" folder of the recomp. The game reads it in place of its own files.
 *
 * Nothing of the user is deleted. A folder that the patcher did not write is renamed, and stays beside the new one. The
 * new folder is first written under another name, so a failure never leaves half of it.
 */

import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { findUnsafeNameReason } from "../../core/formats/zip/fileNames.ts";

/** This file is in the folders that the patcher wrote. The next install can replace them. */
export const MODS_MARK = ".kongrade-patcher";

/** The files that a mod can change. A program, a script of the game or a shader is never written. */
const DATA_FILE = /^(?!(?:Lua|Shader|Lib|Executor)\/)(?:.*\.(?:zs|byml|bgyml)|Voxel\/.*\.bin)$/;

/**
 * `files` are by their path in the game. Gives the new name of the folder of the user, or null when there was none to
 * keep.
 */
export function writeModsFolder(modsFolder: string, files: ReadonlyMap<string, Uint8Array>, now = new Date()): string | null {
  [...files.keys()].forEach(requireDataFile);
  const next = unfinishedFolder(modsFolder);
  removeFolder(next);
  mkdirSync(next, { recursive: true });
  for (const [gamePath, data] of files) {
    const target = join(next, ...gamePath.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  writeFileSync(join(next, MODS_MARK), "Written by Kongrade Patcher: replaced at each install.\n");
  const setAside = makeRoom(modsFolder, now);
  renameSync(next, modsFolder);
  return setAside;
}

/** The name of the new folder while it is being written. */
export function unfinishedFolder(modsFolder: string): string {
  return `${modsFolder}.installing`;
}

export function removeFolder(folder: string): void {
  rmSync(folder, { recursive: true, force: true });
}

/**
 * The paths come from names that were already checked. They are checked once more here, where a mistake would do harm.
 */
function requireDataFile(gamePath: string): void {
  const reason = findUnsafeNameReason(gamePath) ?? (DATA_FILE.test(gamePath) ? null : "it is not one of the game's data files a mod may change");
  if (reason !== null) {
    throw new Error(`The file "${gamePath}" cannot be written in the mods folder: ${reason}.`);
  }
}

/** Deletes the folder that the patcher wrote, or renames the one of the user. */
function makeRoom(modsFolder: string, now: Date): string | null {
  if (!existsSync(modsFolder)) {
    return null;
  }
  if (existsSync(join(modsFolder, MODS_MARK))) {
    removeFolder(modsFolder);
    return null;
  }
  const plain = `${modsFolder} (before Kongrade Patcher)`;
  const setAside = existsSync(plain) ? `${plain} ${now.toISOString().slice(0, 19).replace(/:/g, "-")}` : plain;
  renameSync(modsFolder, setAside);
  return setAside;
}
