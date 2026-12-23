/**
 * Gives tests access to the user's own game files, when they are configured.
 *
 * Tests that need game files call `openConfiguredRomfs()`. When no installation is configured, they are reported as
 * skipped with a clear reason, never as passed: a test that did not run protects nothing.
 */

import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { findGameInstallFolder, openGameInstallation } from "../../core/game/gameInstallation.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The game reader, and whether the installation has add-on content (DK Island's ground is there). */
export type ConfiguredRomfs = { readonly romfs: RomfsReader; readonly hasAddOnContent: boolean } | { readonly skipReason: string };

let cached: ConfiguredRomfs | undefined;

export function openConfiguredRomfs(): ConfiguredRomfs {
  if (cached !== undefined) {
    return cached;
  }
  const folder = findGameInstallFolder(projectRoot, process.env);
  if (folder === null) {
    cached = {
      skipReason:
        "No game installation is configured: set BNZ_RECOMP_INSTALL or create local-settings.json (see the README).",
    };
    return cached;
  }
  const installation = openGameInstallation(folder);
  cached =
    "problem" in installation
      ? { skipReason: installation.problem }
      : { romfs: new RomfsReader(installation), hasAddOnContent: installation.addOnFolders.length > 0 };
  return cached;
}
