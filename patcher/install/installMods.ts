/**
 * "Install": applies the mods to the user's own game files, and writes the result in the "mods" folder of the recomp.
 */

import { applyBnzonPatches, type ModToApply } from "../../core/bnzon/applyPatches.ts";
import type { InstalledVersions } from "../../core/game/installedVersions.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { InstallProgress } from "../patcherTypes.ts";
import { writeModsFolder } from "./modsFolder.ts";

export interface Installation {
  /** The mods, in their order. */
  readonly mods: readonly ModToApply[];
  readonly game: GameFileSource;
  /** The versions of this computer. Null when nobody knows them. */
  readonly versions: InstalledVersions | null;
  readonly modsFolder: string;
}

export interface InstallOutcome {
  /** How many files were written. */
  readonly files: number;
  /** Where the folder of the user was moved. Null when there was none to keep. */
  readonly setAside: string | null;
}

/** The part of the progress that the mods take. The writing of the folder takes the rest. */
const MODS_SHARE = 0.95;

/** An error says which mod cannot be installed. `onProgress` hears each step. */
export function installMods(
  { mods, game, versions, modsFolder }: Installation,
  onProgress: (progress: InstallProgress) => void = () => undefined,
): InstallOutcome {
  if (mods.length === 0) {
    throw new Error("There is no mod to install.");
  }
  const { files } = applyBnzonPatches(mods, game, versions, ({ fraction, step }) => onProgress({ fraction: fraction * MODS_SHARE, step }));
  const step = { kind: "write", count: files.size } as const;
  onProgress({ fraction: MODS_SHARE, step });
  const setAside = writeModsFolder(modsFolder, files);
  onProgress({ fraction: 1, step });
  return { files: files.size, setAside };
}
