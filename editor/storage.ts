/**
 * Measures the space that Kongrade takes on the computer, for "Storage" in the Parameters. The page asks for a part by
 * its name. Only this file knows the folders.
 */

import { existsSync, rmSync, writeFileSync } from "node:fs";
import { lstat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { LOCAL_SETTINGS_FILE_NAME } from "../core/app/settingsPlace.ts";
import { STATE_FILE_NAME } from "../patcher/library/libraryState.ts";
import { MODATORY_FOLDER_NAME } from "../patcher/library/modatoryMod.ts";
import { LIBRARY_FOLDER_NAME } from "../patcher/library/modLibrary.ts";
import { TEXTURE_CACHE_FOLDER } from "./textureCache.ts";
import { BUILDS_FILE_NAME } from "./viewer/catalogue/builds/readBuilds.ts";
import { MODELS_FILE_NAME } from "./viewer/catalogue/models/readMyModels.ts";
import type { ClearablePart, StorageView } from "./viewer/settings/storageTypes.ts";

/** The folders where Chromium keeps what makes the 3D view start faster, in the folder of an app. */
const VIEW_CACHE_FOLDERS = ["Cache", "Code Cache", "DawnGraphiteCache", "DawnWebGPUCache", "GPUCache", "GPUPersistentCache", "GrShaderCache", "ShaderCache"];

/** With this file in the folder of the editor, the cache of the 3D view is cleared before the next start. */
const CLEAR_VIEW_MARK = "clear-view-cache";

/** What the user made or chose, in the folder of each app. Their 3D models are a part of their own. */
const YOURS_IN_EDITOR = ["asset-catalogue.json", BUILDS_FILE_NAME, "game-npcs.json", LOCAL_SETTINGS_FILE_NAME];
const YOURS_IN_PATCHER = [LIBRARY_FOLDER_NAME, MODATORY_FOLDER_NAME, STATE_FILE_NAME, "settings.json"];

export interface StoragePlaces {
  /** What each app keeps for the user. The one of the patcher can be missing. */
  readonly editorFolder: string;
  readonly patcherFolder: string;
  /** The file of the settings. It is in the folder of the project when the editor runs from its sources. */
  readonly settingsFile: string;
  /** The apps themselves: their folders, or the only file of an AppImage. */
  readonly programs: readonly string[];
}

export async function measureStorage({ editorFolder, patcherFolder, settingsFile, programs }: StoragePlaces): Promise<StorageView> {
  const ofUser = new Set([...(await namedIn(editorFolder, YOURS_IN_EDITOR)), ...(await namedIn(patcherFolder, YOURS_IN_PATCHER)), settingsFile]);
  const [textures, view, models, yours, inFolders, program, settings] = await Promise.all([
    bytesOf(join(editorFolder, TEXTURE_CACHE_FOLDER)),
    bytesOfAll(VIEW_CACHE_FOLDERS.map((name) => join(editorFolder, name))),
    bytesOfAll(await namedIn(editorFolder, [MODELS_FILE_NAME])),
    bytesOfAll([...ofUser]),
    bytesOfAll([editorFolder, patcherFolder]),
    bytesOfAll(programs),
    settingsFile.startsWith(editorFolder) ? 0 : bytesOf(settingsFile),
  ]);
  // The rest of the two folders is what the apps need to run.
  const rest = Math.max(0, inFolders + settings - textures - view - models - yours);
  return { textures, view, apps: program + rest, models, yours, viewAtNextStart: existsSync(join(editorFolder, CLEAR_VIEW_MARK)) };
}

/** Clears a cache. The editor is using the one of the 3D view, so that one is only cleared before the next start. */
export async function clearStorage(editorFolder: string, part: ClearablePart): Promise<void> {
  if (part === "textures") {
    await rm(join(editorFolder, TEXTURE_CACHE_FOLDER), { recursive: true, force: true });
  } else {
    writeFileSync(join(editorFolder, CLEAR_VIEW_MARK), "");
  }
}

/** Clears the cache of the 3D view, when the user asked for it. It must run before Electron opens the folder. */
export function clearMarkedViewCache(editorFolder: string): void {
  const mark = join(editorFolder, CLEAR_VIEW_MARK);
  if (!existsSync(mark)) {
    return;
  }
  for (const name of VIEW_CACHE_FOLDERS) {
    try {
      rmSync(join(editorFolder, name), { recursive: true, force: true });
    } catch {
      // Another editor is using it, so it stays.
    }
  }
  rmSync(mark, { force: true });
}

/** The size of a file, or of all that a folder has. What is missing or cannot be read counts for nothing. */
export async function bytesOf(path: string): Promise<number> {
  try {
    const found = await lstat(path);
    if (found.isDirectory()) {
      return await bytesOfAll((await readdir(path)).map((name) => join(path, name)));
    }
    // A link to another place does not count.
    return found.isFile() ? found.size : 0;
  } catch {
    return 0;
  }
}

async function bytesOfAll(paths: readonly string[]): Promise<number> {
  return (await Promise.all(paths.map(bytesOf))).reduce((sum, size) => sum + size, 0);
}

/** What a folder has under one of these names. A copy beside it, such as "asset-catalogue.json.bak", counts too. */
async function namedIn(folder: string, names: readonly string[]): Promise<string[]> {
  try {
    const found = await readdir(folder);
    return found.filter((entry) => names.some((name) => entry === name || entry.startsWith(`${name}.`))).map((entry) => join(folder, entry));
  } catch {
    return [];
  }
}
