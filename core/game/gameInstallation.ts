/**
 * Finds the user's own recomp installation, where all game files are read.
 *
 * The project contains no game file. The path to the installation comes from (in this order):
 *   1. the environment variable BNZ_RECOMP_INSTALL;
 *   2. the file "local-settings.json" at the root of the project: { "recompInstallFolder": "C:\\...\\install folder" }
 *      (a personal file, never shared or committed; installed: in the user's profile, core/app/settingsPlace.ts);
 *   3. the folders around the program: the normal place of the editor is its own folder inside the recomp's install
 *      folder, next to "romfs" and "mods". The editor must not be inside "mods": the recomp reads every file there as
 *      a game file at start, and stops the game if one of them changes while it runs.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { localSettingsPath } from "../app/settingsPlace.ts";

export const INSTALL_FOLDER_ENVIRONMENT_VARIABLE = "BNZ_RECOMP_INSTALL";
/**
 * How many parent folders the search climbs from the program's folder. 2 covers "install folder/editor" and
 * "install folder/editor/resources" (the layout of a packaged desktop application).
 */
const MAXIMUM_PARENT_LEVELS = 2;

/** True when the folder looks like a recomp install folder (it holds the packed game files). */
export function isInstallFolder(folder: string): boolean {
  return existsSync(join(folder, "romfs", "index.json")) && existsSync(join(folder, "romfs", "romfs.bin"));
}

/** Looks for the install folder in the program's folder and its parents. Returns null when none is found. */
export function findInstallFolderAround(programFolder: string): string | null {
  let folder = resolve(programFolder);
  for (let level = 0; level <= MAXIMUM_PARENT_LEVELS; level++) {
    if (isInstallFolder(folder)) {
      return folder;
    }
    const parent = dirname(folder);
    if (parent === folder) {
      return null;
    }
    folder = parent;
  }
  return null;
}

export interface GameInstallation {
  /** The recomp's "install folder", which holds "romfs", "exefs" and "mods". */
  readonly installFolder: string;
  readonly romfsFolder: string;
  /**
   * The game's add-on content, when the user has it: each "aoc-<n>" folder of the install folder that holds
   * "aoc-index.bin" and "romfs.bin", in the order of their number (DK Island's ground is there, not in "romfs").
   */
  readonly addOnFolders: readonly string[];
  /** Where the recomp reads mods: loose files whose path below this folder is their game path. */
  readonly modsFolder: string;
}

/** Checks a folder and returns the installation, or a message that says what is wrong. */
export function openGameInstallation(installFolder: string): GameInstallation | { readonly problem: string } {
  const romfsFolder = join(installFolder, "romfs");
  for (const required of ["index.json", "romfs.bin"]) {
    if (!existsSync(join(romfsFolder, required))) {
      return { problem: `The folder "${installFolder}" is not a recomp install folder: "romfs/${required}" is missing.` };
    }
  }
  return { installFolder, romfsFolder, addOnFolders: addOnFoldersOf(installFolder), modsFolder: join(installFolder, "mods") };
}

/** The name of an add-on content folder ("aoc-1"), and the two files that make it one. */
const ADD_ON_FOLDER = /^aoc-(\d+)$/;
export const ADD_ON_INDEX_FILE = "aoc-index.bin";
export const ADD_ON_DATA_FILE = "romfs.bin";

/** The add-on content folders of an install folder, by their number; none when it has none. */
function addOnFoldersOf(installFolder: string): string[] {
  return readdirSync(installFolder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && ADD_ON_FOLDER.test(entry.name))
    .map((entry) => ({ folder: join(installFolder, entry.name), number: Number(ADD_ON_FOLDER.exec(entry.name)?.[1]) }))
    .filter(({ folder }) => existsSync(join(folder, ADD_ON_INDEX_FILE)) && existsSync(join(folder, ADD_ON_DATA_FILE)))
    .sort((a, b) => a.number - b.number)
    .map(({ folder }) => folder);
}

/** Finds the install folder: environment variable, then local settings, then the folders around the program. */
export function findGameInstallFolder(projectRoot: string, environment: NodeJS.ProcessEnv): string | null {
  const fromEnvironment = environment[INSTALL_FOLDER_ENVIRONMENT_VARIABLE];
  if (fromEnvironment !== undefined && fromEnvironment.trim() !== "") {
    return fromEnvironment;
  }
  const settingsPath = localSettingsPath(projectRoot, environment);
  if (!existsSync(settingsPath)) {
    return findInstallFolderAround(projectRoot);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(settingsPath, "utf-8"));
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `"${settingsPath}" is not valid JSON (${reason}). In JSON, each "\\" of a Windows path must be written "\\\\".`,
    );
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`"${settingsPath}" must contain an object with a "recompInstallFolder" text value.`);
  }
  if (!("recompInstallFolder" in parsed)) {
    // Another setting was kept before the game was chosen.
    return findInstallFolderAround(projectRoot);
  }
  const folder: unknown = parsed.recompInstallFolder;
  if (typeof folder !== "string" || folder.trim() === "") {
    throw new Error(`"recompInstallFolder" in "${settingsPath}" must be a non-empty text value.`);
  }
  return folder;
}
