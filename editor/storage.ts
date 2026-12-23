/**
 * The space Kongrade takes on the computer, part by part, for the Parameters' "Storage":
 * the cache of the game's textures and the cache of the 3D view, which can be cleared (they are made again), the two apps,
 * and what belongs to the user (catalogue, mods, settings), which is never cleared from here. The window asks for a part
 * by its name; the folders are named here only.
 */

import { lstat, readdir, rm } from "node:fs/promises";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOCAL_SETTINGS_FILE_NAME } from "../core/app/settingsPlace.ts";
import { LIBRARY_FOLDER_NAME, MODATORY_FOLDER_NAME, STATE_FILE_NAME } from "../patcher/modLibrary.ts";
import { TEXTURE_CACHE_FOLDER } from "./textureCache.ts";
import { BUILDS_FILE_NAME } from "./viewer/myBuilds.ts";
import type { ClearablePart, StorageView } from "./viewer/storageTypes.ts";

/** What Chromium keeps to start the 3D view faster, below an app's folder. */
export const VIEW_CACHE_FOLDERS = [
  "Cache",
  "Code Cache",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GPUCache",
  "GPUPersistentCache",
  "GrShaderCache",
  "ShaderCache",
] as const;

/** In the editor's folder: the 3D view's cache is to be cleared before the next start (Chromium holds it while it runs). */
export const CLEAR_VIEW_MARK = "clear-view-cache";

/** What the user made or chose, below the editor's folder and below the patcher's (a copy made of one counts with it). */
const YOURS_IN_EDITOR = ["asset-catalogue.json", BUILDS_FILE_NAME, "game-npcs.json", LOCAL_SETTINGS_FILE_NAME] as const;
const YOURS_IN_PATCHER = [LIBRARY_FOLDER_NAME, MODATORY_FOLDER_NAME, STATE_FILE_NAME, "settings.json"] as const;

export interface StoragePlaces {
  /** The editor's folder in the user's profile. */
  readonly editorFolder: string;
  /** The patcher's, which may not exist yet. */
  readonly patcherFolder: string;
  /** Where the settings are kept (from the sources: in the project, not in the profile). */
  readonly settingsFile: string;
  /** The program and its files: folders, or the one file of an AppImage. */
  readonly programs: readonly string[];
}

/** The bytes of a file, or of everything in a folder (links are not followed); 0 when there is none, or it cannot be read. */
export async function bytesOf(path: string): Promise<number> {
  try {
    const found = await lstat(path);
    if (!found.isDirectory()) {
      return found.isFile() ? found.size : 0;
    }
    const sizes = await Promise.all((await readdir(path)).map((name) => bytesOf(join(path, name))));
    return sizes.reduce((sum, size) => sum + size, 0);
  } catch {
    return 0;
  }
}

async function bytesOfAll(paths: readonly string[]): Promise<number> {
  return (await Promise.all(paths.map(bytesOf))).reduce((sum, size) => sum + size, 0);
}

/** The names in a folder that are one of `names`, or a copy beside it ("asset-catalogue.json.bak"). */
async function owned(folder: string, names: readonly string[]): Promise<string[]> {
  try {
    return (await readdir(folder)).filter((found) => names.some((name) => found === name || found.startsWith(`${name}.`))).map((found) => join(folder, found));
  } catch {
    return [];
  }
}

export async function measureStorage(places: StoragePlaces): Promise<StorageView> {
  const { editorFolder, patcherFolder, settingsFile, programs } = places;
  const mine = [...new Set([...(await owned(editorFolder, YOURS_IN_EDITOR)), ...(await owned(patcherFolder, YOURS_IN_PATCHER)), settingsFile])];
  const [textures, view, yours, inEditor, inPatcher, program, settings] = await Promise.all([
    bytesOf(join(editorFolder, TEXTURE_CACHE_FOLDER)),
    bytesOfAll(VIEW_CACHE_FOLDERS.map((name) => join(editorFolder, name))),
    bytesOfAll(mine),
    bytesOf(editorFolder),
    bytesOf(patcherFolder),
    bytesOfAll(programs),
    settingsFile.startsWith(editorFolder) ? 0 : bytesOf(settingsFile),
  ]);
  // What is left in the two folders is what the apps keep to run (window, network…).
  const apps = program + Math.max(0, inEditor + inPatcher + settings - textures - view - yours);
  return { textures, view, apps, yours, viewAtNextStart: existsSync(join(editorFolder, CLEAR_VIEW_MARK)) };
}

/**
 * Clears one cache of the editor's folder. The 3D view's is in use while the editor runs: it is cleared before the next
 * start (`clearMarkedViewCache`).
 */
export async function clearStorage(editorFolder: string, part: ClearablePart): Promise<void> {
  if (part === "textures") {
    await rm(join(editorFolder, TEXTURE_CACHE_FOLDER), { recursive: true, force: true });
  } else {
    writeFileSync(join(editorFolder, CLEAR_VIEW_MARK), "", "utf-8");
  }
}

/** Before anything opens the profile: the 3D view's cache goes when the user asked for it. */
export function clearMarkedViewCache(editorFolder: string): void {
  const mark = join(editorFolder, CLEAR_VIEW_MARK);
  if (!existsSync(mark)) {
    return;
  }
  for (const name of VIEW_CACHE_FOLDERS) {
    try {
      rmSync(join(editorFolder, name), { recursive: true, force: true });
    } catch {
      // Another editor still holds it: it stays, as before.
    }
  }
  rmSync(mark, { force: true });
}
