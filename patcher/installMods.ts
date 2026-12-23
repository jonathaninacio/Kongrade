/**
 * Kongrade Patcher's "Install" (applyBnzonPatches into "mods", game closed,
 * the old content set aside): the mods are applied together on the user's own game files (core/bnzon/applyPatches.ts;
 * the last one's tunnels plugged), and the files they give become the recomp's "mods" folder.
 *
 *   - A "mods" folder the patcher did not write (no `.kongrade-patcher` mark in it) is set aside, renamed
 *     "mods (before Kongrade Patcher)" (with the date when that name is taken): nothing of the user's is deleted.
 *     One the patcher wrote is replaced.
 *   - The new folder is written beside it first ("mods.installing"), then renamed: a failure never leaves half a mods
 *     folder.
 *
 * Node only, no window (tests/patcher/installMods.test.ts).
 */

import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { applyBnzonPatches, applyBnzonPatchSteps, type ModsResult } from "../core/bnzon/applyPatches.ts";
import { findUnsafeNameReason } from "../core/formats/zip.ts";
import type { InstallProgress } from "./patcherTypes.ts";
import type { InstalledVersions } from "../core/game/installedVersions.ts";
import type { GameFileSource } from "../core/maps/stageMapFile.ts";
import type { InstallItem } from "./modLibrary.ts";

/** The mark of a "mods" folder written by Kongrade Patcher (its content may be replaced at the next install). */
export const MODS_MARK = ".kongrade-patcher";

/** What patcher/installWorker.ts is given: the recomp's install folder, the mods in order, the "mods" folder to write. */
export interface InstallWorkerInput {
  readonly installFolder: string;
  readonly items: readonly InstallItem[];
  readonly modsFolder: string;
}

/** What patcher/installWorker.ts says: how far it has gone, then its end (the files written, the folder set aside) or what failed. */
export type InstallWorkerMessage =
  | { readonly progress: InstallProgress }
  | { readonly done: InstallWorkerDone }
  | { readonly error: string };

export interface InstallWorkerDone {
  readonly files: number;
  readonly setAside: string | null;
}

export interface InstallOutcome {
  readonly result: ModsResult;
  /** Where the user's former "mods" folder was set aside, or null (none, or one the patcher had written). */
  readonly setAside: string | null;
}

/** The only kinds of files an install writes: the game's data. Never a program, a script of the game, or a shader. */
const DATA_FILE = /^(?!(?:Lua|Shader|Lib|Executor)\/)(?:.*\.(?:zs|byml|bgyml)|Voxel\/.*\.bin)$/;

/** Writes `files` (by game path) as the content of `modsFolder`, setting a folder of the user's aside first. */
export function writeModsFolder(modsFolder: string, files: ReadonlyMap<string, Uint8Array>, now = new Date()): string | null {
  // The core makes every path from checked names; checked once more where it matters: nothing is written elsewhere.
  for (const gamePath of files.keys()) {
    const reason = findUnsafeNameReason(gamePath);
    if (reason !== null) {
      throw new Error(`The file "${gamePath}" cannot be written in the mods folder: ${reason}.`);
    }
    if (!DATA_FILE.test(gamePath)) {
      throw new Error(`The file "${gamePath}" cannot be written in the mods folder: it is not one of the game's data files a mod may change.`);
    }
  }
  const next = `${modsFolder}.installing`;
  rmSync(next, { recursive: true, force: true });
  mkdirSync(next, { recursive: true });
  for (const [gamePath, data] of files) {
    const target = join(next, ...gamePath.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  writeFileSync(join(next, MODS_MARK), "Written by Kongrade Patcher: replaced at each install.\n", "utf-8");
  let setAside: string | null = null;
  if (existsSync(modsFolder)) {
    if (existsSync(join(modsFolder, MODS_MARK))) {
      rmSync(modsFolder, { recursive: true, force: true });
    } else {
      const plain = `${modsFolder} (before Kongrade Patcher)`;
      setAside = existsSync(plain) ? `${plain} ${now.toISOString().slice(0, 19).replace(/:/g, "-")}` : plain;
      renameSync(modsFolder, setAside);
    }
  }
  renameSync(next, modsFolder);
  return setAside;
}

/** Applies `items` in order on `game` and writes the result as `modsFolder`. Throws, naming the mod, when one fails. */
export function installMods(items: readonly InstallItem[], game: GameFileSource, installed: InstalledVersions | null, modsFolder: string): InstallOutcome {
  if (items.length === 0) {
    throw new Error("There is no mod to install.");
  }
  const result = applyBnzonPatches(
    items.map((item) => ({ name: item.name, patch: item.patch, assets: item.assets })),
    game,
    installed,
  );
  return { result, setAside: writeModsFolder(modsFolder, result.files) };
}

/** Lets the main process handle its other events (the window's messages) before the next step. */
function nextTurn(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * The same as `installMods`, step by step: `onProgress` hears how far it has gone (each mod applied, each voxel piece
 * built, the files compressed, then the mods folder written), so that the window can show a progress bar. The patcher
 * runs it in a worker thread (patcher/installWorker.ts): the main process stays free for the window.
 */
export async function installModsWithProgress(
  items: readonly InstallItem[],
  game: GameFileSource,
  installed: InstalledVersions | null,
  modsFolder: string,
  onProgress: (progress: InstallProgress) => void,
): Promise<InstallOutcome> {
  if (items.length === 0) {
    throw new Error("There is no mod to install.");
  }
  // Applying takes 95 % of the bar; writing the folder, the rest.
  const applyShare = 0.95;
  const steps = applyBnzonPatchSteps(
    items.map((item) => ({ name: item.name, patch: item.patch, assets: item.assets })),
    game,
    installed,
  );
  let result: ModsResult;
  for (;;) {
    const next = steps.next();
    if (next.done === true) {
      result = next.value;
      break;
    }
    onProgress({ fraction: next.value.fraction * applyShare, step: next.value.step });
    await nextTurn();
  }
  onProgress({ fraction: applyShare, step: { kind: "write", count: result.files.size } });
  await nextTurn();
  const setAside = writeModsFolder(modsFolder, result.files);
  onProgress({ fraction: 1, step: { kind: "write", count: result.files.size } });
  return { result, setAside };
}
