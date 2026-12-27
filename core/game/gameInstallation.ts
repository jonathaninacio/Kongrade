/**
 * Finds the recomp of the user, where all the files of the game are read. The project has no file of the game. The
 * folder is looked for in this order:
 * 1. the variable BNZ_RECOMP_INSTALL;
 * 2. the settings: { "recompInstallFolder": "C:\\...\\install folder" }. core/app/settingsPlace.ts says where they are;
 * 3. the folders around the program, because the editor can be in a folder beside "romfs" and "mods".
 * ⚠️ The editor must not be inside "mods". The recomp reads every file there, and stops the game when one of them
 * changes.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { localSettingsPath } from "../app/settingsPlace.ts";
import { errorMessage } from "../errorMessage.ts";
import { isJsonObject, type JsonValue, parseJson } from "../formats/json.ts";

const INSTALL_FOLDER_ENVIRONMENT_VARIABLE = "BNZ_RECOMP_INSTALL";
/**
 * How many folders up the search goes from the folder of the program. An installed app is in "install folder/editor" or
 * in "install folder/editor/resources", so it needs 2.
 */
const MAXIMUM_PARENT_LEVELS = 2;

/** Whether a folder looks like the "install folder" of a recomp. Such a folder holds the packed files of the game. */
export function isInstallFolder(folder: string): boolean {
  return existsSync(join(folder, "romfs", "index.json")) && existsSync(join(folder, "romfs", "romfs.bin"));
}

/** Looks for the install folder in the folder of the program and in the ones above it. Null when there is none. */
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
  /** The "install folder" of the recomp. It holds "romfs", "exefs" and "mods". */
  readonly installFolder: string;
  readonly romfsFolder: string;
  /**
   * The add-on content of the game, when the user has it. Each part is a folder "aoc-<number>" with "aoc-index.bin" and
   * "romfs.bin". The ground of DK Island is there, not in "romfs".
   */
  readonly addOnFolders: readonly string[];
  /** The folder where the recomp reads the mods. A file has the same path there as in the game. */
  readonly modsFolder: string;
}

/** Checks a folder. The answer is the installation, or a message that says what is wrong. */
export function openGameInstallation(installFolder: string): GameInstallation | { readonly problem: string } {
  const romfsFolder = join(installFolder, "romfs");
  for (const required of ["index.json", "romfs.bin"]) {
    if (!existsSync(join(romfsFolder, required))) {
      return { problem: `The folder "${installFolder}" is not a recomp install folder: "romfs/${required}" is missing.` };
    }
  }
  return { installFolder, romfsFolder, addOnFolders: addOnFoldersOf(installFolder), modsFolder: join(installFolder, "mods") };
}

/** An add-on of the game has its own folder, such as "aoc-1", with these two files. */
const ADD_ON_FOLDER = /^aoc-(\d+)$/;
export const ADD_ON_INDEX_FILE = "aoc-index.bin";
export const ADD_ON_DATA_FILE = "romfs.bin";

/** The folders of the add-on content, in the order of their numbers. */
function addOnFoldersOf(installFolder: string): string[] {
  return readdirSync(installFolder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && ADD_ON_FOLDER.test(entry.name))
    .map((entry) => ({ folder: join(installFolder, entry.name), number: Number(ADD_ON_FOLDER.exec(entry.name)?.[1]) }))
    .filter(({ folder }) => existsSync(join(folder, ADD_ON_INDEX_FILE)) && existsSync(join(folder, ADD_ON_DATA_FILE)))
    .sort((a, b) => a.number - b.number)
    .map(({ folder }) => folder);
}

/**
 * Finds the install folder. It is looked for in the environment variable, then in the local settings, then in the
 * folders around the program.
 */
export function findGameInstallFolder(projectRoot: string, environment: NodeJS.ProcessEnv): string | null {
  const fromEnvironment = environment[INSTALL_FOLDER_ENVIRONMENT_VARIABLE];
  if (fromEnvironment !== undefined && fromEnvironment.trim() !== "") {
    return fromEnvironment;
  }
  const settingsPath = localSettingsPath(projectRoot, environment);
  if (!existsSync(settingsPath)) {
    return findInstallFolderAround(projectRoot);
  }
  let settings: JsonValue;
  try {
    settings = parseJson(readFileSync(settingsPath, "utf-8"));
  } catch (error: unknown) {
    const reason = errorMessage(error);
    throw new Error(
      `"${settingsPath}" is not valid JSON (${reason}). In JSON, each "\\" of a Windows path must be written "\\\\".`,
    );
  }
  if (!isJsonObject(settings)) {
    throw new Error(`"${settingsPath}" must contain an object with a "recompInstallFolder" text value.`);
  }
  const folder = settings["recompInstallFolder"];
  if (folder === undefined) {
    // The settings can already exist, with another setting in them.
    return findInstallFolderAround(projectRoot);
  }
  if (typeof folder !== "string" || folder.trim() === "") {
    throw new Error(`"recompInstallFolder" in "${settingsPath}" must be a non-empty text value.`);
  }
  return folder;
}
