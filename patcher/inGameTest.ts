/**
 * Kongrade Editor's "Test in game": the user's "mods" folder is set aside (renamed, at once
 * whatever its size), the mod being made is written in its place (after the mandatory mod), the game is launched, and
 * once the game is closed the folder set aside is put back. Only the recomp's "mods" folder is touched, never the game's
 * own files.
 *
 * While a test runs, the folder set aside is there: it is the test's mark. Kongrade Patcher does not install then, and
 * an editor that stopped during a test puts it back when it opens the game again (the game closed).
 */

import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { writeModsFolder } from "./installMods.ts";

/** Written in the folder set aside when there was no "mods" folder before the test: nothing to put back. */
const NO_MODS_FOLDER = ".no-mods-folder";

/** Where the user's "mods" folder waits during a test. */
export function inGameTestBackup(modsFolder: string): string {
  return `${modsFolder} (Kongrade Editor test backup)`;
}

/** True while a test in game holds the "mods" folder (or one stopped without putting it back). */
export function inGameTestRunning(modsFolder: string): boolean {
  return existsSync(inGameTestBackup(modsFolder));
}

/**
 * Sets the user's "mods" folder aside and writes `files` (by game path) in its place. Throws (the folder put back)
 * when it cannot; and when a test already holds it.
 */
export function startInGameTest(modsFolder: string, files: ReadonlyMap<string, Uint8Array>): void {
  const backup = inGameTestBackup(modsFolder);
  if (existsSync(backup)) {
    throw new Error(`A test in game already holds the "mods" folder (its own is in "${backup}"): close the game, or put it back first.`);
  }
  if (existsSync(modsFolder)) {
    renameSync(modsFolder, backup);
  } else {
    mkdirSync(backup, { recursive: true });
    writeFileSync(join(backup, NO_MODS_FOLDER), "There was no mods folder before the test.\n", "utf-8");
  }
  try {
    writeModsFolder(modsFolder, files);
  } catch (error: unknown) {
    endInGameTest(modsFolder);
    throw error;
  }
}

/**
 * Puts the user's "mods" folder back as it was before the test (the test's folder removed). False when no test held
 * it. Throws when a file is still in use (the game still open).
 */
export function endInGameTest(modsFolder: string): boolean {
  const backup = inGameTestBackup(modsFolder);
  if (!existsSync(backup)) {
    return false;
  }
  rmSync(`${modsFolder}.installing`, { recursive: true, force: true });
  rmSync(modsFolder, { recursive: true, force: true });
  if (existsSync(join(backup, NO_MODS_FOLDER))) {
    rmSync(backup, { recursive: true, force: true });
  } else {
    renameSync(backup, modsFolder);
  }
  return true;
}
