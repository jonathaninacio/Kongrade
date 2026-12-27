/**
 * What the patcher's program knows of itself: its folder, its version, its page, and the settings that developers give.
 */

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "electron";
import { readSuiteVersion } from "../../core/about/suiteVersion.ts";
import { pageAddress } from "../../core/app/localOnly.ts";

export const APP_NAME = "Kongrade Patcher";

/** The folder of the project. This file runs from build/patcher/main/. */
export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The address of the patcher's page. */
export const PAGE = pageAddress("patcher");

export const APP_VERSION = readSuiteVersion(projectRoot);

/** The folder of the mandatory mod that the patcher ships. */
export const MODATORY_FOLDER = join(projectRoot, "patcher", "modatory");

/**
 * A setting that developers give with an environment variable, to check the patcher apart from their own files. It is
 * null when it is not given, and always in an installed app.
 *   - BNZ_PATCHER_PROFILE: another folder for all that the patcher keeps for its user.
 *   - BNZ_PATCHER_IMPORT: the mod that "Import mod" opens, without a dialog.
 */
export function developerSetting(name: "BNZ_PATCHER_PROFILE" | "BNZ_PATCHER_IMPORT"): string | null {
  const value = app.isPackaged ? undefined : process.env[name];
  return value === undefined || value === "" ? null : resolve(value);
}
