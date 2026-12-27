/**
 * What the editor's program knows of itself: its folder, its version, its page, and the settings that developers give.
 */

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "electron";
import { readSuiteVersion } from "../../core/about/suiteVersion.ts";
import { pageAddress } from "../../core/app/localOnly.ts";

/** The folder of the project. This file runs from build/editor/main/. */
export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The address of the editor's page. */
export const PAGE = pageAddress("editor");

export const APP_VERSION = readSuiteVersion(projectRoot);

/**
 * A setting that developers give with an environment variable, to check the editor apart from their own files. It is
 * null when it is not given, and always in an installed app.
 *   - BNZ_VIEWER_PROFILE: another folder for all that the editor keeps for its user.
 *   - BNZ_VIEWER_CATALOGUE_FILE: another file for the catalogue.
 *   - BNZ_VIEWER_SESSION: the session that "Open session" opens, without a dialog.
 */
export function developerSetting(name: "BNZ_VIEWER_PROFILE" | "BNZ_VIEWER_CATALOGUE_FILE" | "BNZ_VIEWER_SESSION"): string | null {
  const value = app.isPackaged ? undefined : process.env[name];
  return value === undefined || value === "" ? null : resolve(value);
}
