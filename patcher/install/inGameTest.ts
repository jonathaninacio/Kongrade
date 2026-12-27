/**
 * "Test in game" of the editor. During the test, the "mods" folder of the recomp has the mod that the user is making,
 * after the mandatory mod. The folder of the user is renamed, and comes back once the game is closed.
 *
 * As long as the renamed folder exists, a test is running, or the editor stopped before its end. The patcher then
 * installs nothing, and the editor puts the folder back the next time it opens the game.
 */

import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { removeFolder, unfinishedFolder, writeModsFolder } from "./modsFolder.ts";

/** This file is in the folder that waits when the user had no "mods" folder. */
const NO_MODS_FOLDER = ".no-mods-folder";

/** The name of the folder of the user during a test. */
export function inGameTestBackup(modsFolder: string): string {
  return `${modsFolder} (Kongrade Editor test backup)`;
}

export function inGameTestRunning(modsFolder: string): boolean {
  return existsSync(inGameTestBackup(modsFolder));
}

/** `files` are by their path in the game. When they cannot be written, the folder of the user comes back at once. */
export function startInGameTest(modsFolder: string, files: ReadonlyMap<string, Uint8Array>): void {
  if (inGameTestRunning(modsFolder)) {
    throw new Error(`A test in game already holds the "mods" folder (its own is in "${inGameTestBackup(modsFolder)}"): close the game, or put it back first.`);
  }
  setAside(modsFolder);
  try {
    writeModsFolder(modsFolder, files);
  } catch (error: unknown) {
    endInGameTest(modsFolder);
    throw error;
  }
}

/** Puts the folder of the user back. False when no test was running. It fails while the game is open. */
export function endInGameTest(modsFolder: string): boolean {
  if (!inGameTestRunning(modsFolder)) {
    return false;
  }
  const backup = inGameTestBackup(modsFolder);
  removeFolder(unfinishedFolder(modsFolder));
  removeFolder(modsFolder);
  if (existsSync(join(backup, NO_MODS_FOLDER))) {
    removeFolder(backup);
  } else {
    renameSync(backup, modsFolder);
  }
  return true;
}

function setAside(modsFolder: string): void {
  const backup = inGameTestBackup(modsFolder);
  if (existsSync(modsFolder)) {
    renameSync(modsFolder, backup);
    return;
  }
  mkdirSync(backup, { recursive: true });
  writeFileSync(join(backup, NO_MODS_FOLDER), "There was no mods folder before the test.\n");
}
