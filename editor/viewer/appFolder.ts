/**
 * The app's own folder in the user's profile (Electron's "userData": the asset catalogue, the texture cache, the
 * window's stored state). Its name follows the package's: the app was called "DKB map editor" (folder
 * "dkb-map-editor") before it became Kongrade Editor ("kongrade-editor", 2026-12-04), so at its first start under
 * the new name it moves the old folder, to keep what it had made.
 */

import { existsSync, readdirSync, renameSync, rmdirSync } from "node:fs";
import { join } from "node:path";

/** The folder's name before the app was renamed. */
export const OLD_APP_FOLDER = "dkb-map-editor";

/**
 * Moves the old folder to `newName` in `appData` when the old one exists and the new one is missing or empty
 * (Electron may make it empty before the app is ready). Returns whether it moved it. A folder that cannot be moved
 * (the old app still open) is left alone: the app then starts with a new folder.
 */
export function moveOldAppFolder(appData: string, newName: string): boolean {
  const old = join(appData, OLD_APP_FOLDER);
  const target = join(appData, newName);
  if (newName === OLD_APP_FOLDER || !existsSync(old)) {
    return false;
  }
  try {
    if (existsSync(target)) {
      if (readdirSync(target).length > 0) {
        return false;
      }
      rmdirSync(target);
    }
    renameSync(old, target);
    return true;
  } catch {
    return false;
  }
}
