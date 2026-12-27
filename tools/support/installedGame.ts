/** The game of the user, for the scripts of this folder. */

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findGameInstallFolder, openGameInstallation } from "../../core/game/gameInstallation.ts";
import { type InstalledVersions, readInstalledVersions } from "../../core/game/installedVersions.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export interface InstalledGame {
  readonly romfs: RomfsReader;
  readonly versions: InstalledVersions;
}

/** Opens the game. The error says why it cannot be opened. */
export function openInstalledGame(): InstalledGame {
  const installFolder = findGameInstallFolder(PROJECT_ROOT, process.env);
  if (installFolder === null) {
    throw new Error("No game installation found.");
  }
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    throw new Error(installation.problem);
  }
  return { romfs: new RomfsReader(installation), versions: readInstalledVersions(installation.installFolder) };
}
