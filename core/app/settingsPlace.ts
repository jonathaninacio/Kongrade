/**
 * Where the editor keeps its settings:
 * - from the sources: "local-settings.json" at the root of the project. It is never shared;
 * - installed: in the profile of the user. A user cannot write in the folder of an installed program, and a new version
 *   replaces this folder.
 */

import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";

export const LOCAL_SETTINGS_FILE_NAME = "local-settings.json";
/** The folder of the editor in the profile of the user. Electron calls it "userData". */
export const EDITOR_FOLDER_NAME = "kongrade-editor";
/** The folder of the patcher, beside the one of the editor. */
export const PATCHER_FOLDER_NAME = "kongrade-patcher";
/** The file that holds the code of an installed app. */
const INSTALLED_CODE = "app.asar";

/** The folder where the programs of the user keep their data. Null when the system does not say it. */
export function appDataFolder(environment: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, home: string = homedir()): string | null {
  const named = environment[platform === "win32" ? "APPDATA" : "XDG_CONFIG_HOME"];
  if (named !== undefined && isAbsolute(named)) {
    return named;
  }
  return platform === "win32" ? null : join(home, ".config");
}

/** The settings file of the editor, for the app whose files are in `projectRoot`. */
export function localSettingsPath(projectRoot: string, environment: NodeJS.ProcessEnv): string {
  const appData = basename(projectRoot) === INSTALLED_CODE ? appDataFolder(environment) : null;
  return appData === null ? join(projectRoot, LOCAL_SETTINGS_FILE_NAME) : join(appData, EDITOR_FOLDER_NAME, LOCAL_SETTINGS_FILE_NAME);
}
