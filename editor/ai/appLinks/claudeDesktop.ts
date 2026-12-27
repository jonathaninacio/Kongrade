/**
 * The link with Claude desktop. The editor's entry goes in the app's `claude_desktop_config.json`. A copy of the file
 * is kept first, and the rest of the settings does not change. A file that cannot be read is never written.
 */

import { copyFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { writeWholeFile } from "../../../core/app/writeWholeFile.ts";
import { isJsonObject, type JsonObject, type JsonValue } from "../../../core/formats/json.ts";
import { entryIn, readAppSettings, SERVER_NAME, type ServerStart } from "./editorEntry.ts";
import { foldersIn, type UserPlaces } from "./userPlaces.ts";

const SETTINGS_FILE = "claude_desktop_config.json";

/**
 * The folders that may hold the settings of Claude desktop. New settings go in the first one.
 * - The app may have moved its data to `Claude-Data`.
 * - The version of the Microsoft Store has its own copy of the usual folder.
 * - The usual folder is the one of the classic installer.
 */
export function claudeDesktopFolders(places: UserPlaces): readonly string[] {
  const storeFolders = foldersIn(join(places.localAppData, "Packages"), (name) => name.startsWith("Claude_"));
  return [
    ...foldersIn(join(places.localAppData, "Claude-Data")),
    ...storeFolders.map((folder) => join(folder, "LocalCache", "Roaming", "Claude")),
    ...(places.appData === "" ? [] : [join(places.appData, "Claude")]),
  ].filter((folder) => existsSync(folder));
}

/**
 * The settings file of Claude desktop: the one changed last, or the place of a new one. Null without Claude desktop.
 */
export function claudeDesktopSettings(places: UserPlaces): string | null {
  const files = claudeDesktopFolders(places).map((folder) => join(folder, SETTINGS_FILE));
  const changedAt = (file: string): number => statSync(file).mtimeMs;
  const [lastChanged] = files.filter((file) => existsSync(file)).sort((one, other) => changedAt(other) - changedAt(one));
  return lastChanged ?? files[0] ?? null;
}

export function linkClaudeDesktop(file: string, start: ServerStart): void {
  const settings = readSettings(file);
  const entry = { command: start.command, args: start.args, env: start.env };
  writeSettings(file, settings, { ...serversOf(settings), [SERVER_NAME]: entry });
}

/** Nothing is written when the app was not linked. */
export function unlinkClaudeDesktop(file: string): void {
  const settings = readSettings(file);
  if (entryIn(settings) !== undefined) {
    const { [SERVER_NAME]: _removed, ...others } = serversOf(settings);
    writeSettings(file, settings, others);
  }
}

function readSettings(file: string): JsonObject | null {
  try {
    return readAppSettings(file);
  } catch {
    throw new Error(`Claude desktop's settings (${file}) could not be read: nothing was changed.`);
  }
}

function serversOf(settings: JsonObject | null): JsonObject {
  const servers = settings?.["mcpServers"];
  return isJsonObject(servers) ? servers : {};
}

function writeSettings(file: string, settings: JsonObject | null, mcpServers: JsonValue): void {
  if (settings !== null) {
    copyFileSync(file, `${file}.kongrade-backup`);
  }
  writeWholeFile(file, `${JSON.stringify({ ...settings, mcpServers }, null, 2)}\n`);
}
