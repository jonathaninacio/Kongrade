/**
 * Where the editor keeps its settings (the recomp's folder, the Parameters). From the sources: "local-settings.json" at
 * the root of the project, never shared. Installed: in the user's profile, beside what the editor already keeps there,
 * because nobody can write in an installed program's folder without being an administrator, and a new version replaces it.
 */

import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";

export const LOCAL_SETTINGS_FILE_NAME = "local-settings.json";
/** The editor's folder in the user's profile (Electron's "userData"). */
export const EDITOR_FOLDER_NAME = "kongrade-editor";
/** The patcher's, beside it. */
export const PATCHER_FOLDER_NAME = "kongrade-patcher";
/** The one file an installed app's code is in. */
const INSTALLED_CODE = "app.asar";

/** The folder where the user's programs keep their data, or null when the system names none. */
export function appDataFolder(environment: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, home: string = homedir()): string | null {
  const named = environment[platform === "win32" ? "APPDATA" : "XDG_CONFIG_HOME"];
  if (named !== undefined && isAbsolute(named)) {
    return named;
  }
  return platform === "win32" ? null : join(home, ".config");
}

/** The editor's settings file, for the app whose files are in `projectRoot`. */
export function localSettingsPath(projectRoot: string, environment: NodeJS.ProcessEnv): string {
  const appData = basename(projectRoot) === INSTALLED_CODE ? appDataFolder(environment) : null;
  return appData === null ? join(projectRoot, LOCAL_SETTINGS_FILE_NAME) : join(appData, EDITOR_FOLDER_NAME, LOCAL_SETTINGS_FILE_NAME);
}
