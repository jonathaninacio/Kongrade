/**
 * The folder where the editor keeps what is its own: the catalogue, the textures that were already read, the state of
 * the window. It is in the user's profile, and it has the name of the program.
 *
 * The editor had another name before. At its first start with the new name, it moves the old folder, so that nothing is
 * lost.
 */

import { existsSync, readdirSync, renameSync, rmdirSync } from "node:fs";
import { join } from "node:path";

export const OLD_APP_FOLDER = "dkb-map-editor";

/**
 * Gives the new name to the old folder, unless the new folder has something in it already. The answer says if the
 * folder was moved. It cannot be moved while the old program is open: the editor then starts with a new folder.
 */
export function moveOldAppFolder(appData: string, newName: string): boolean {
  const oldFolder = join(appData, OLD_APP_FOLDER);
  const newFolder = join(appData, newName);
  if (newName === OLD_APP_FOLDER || !existsSync(oldFolder)) {
    return false;
  }
  try {
    // Electron can make the new folder, empty, before the editor is ready.
    if (existsSync(newFolder)) {
      if (readdirSync(newFolder).length > 0) {
        return false;
      }
      rmdirSync(newFolder);
    }
    renameSync(oldFolder, newFolder);
    return true;
  } catch {
    return false;
  }
}
