/**
 * The settings of the editor, in their file (core/app/settingsPlace.ts).
 */

import { existsSync, readFileSync } from "node:fs";
import { localSettingsPath } from "../../core/app/settingsPlace.ts";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import { isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import type { AppSettings } from "../viewer/settings/appSettings.ts";
import { readAppSettings } from "../viewer/settings/readAppSettings.ts";
import { projectRoot } from "./program.ts";

export function settingsPath(): string {
  return localSettingsPath(projectRoot, process.env);
}

function readSettingsFile(): JsonObject {
  if (!existsSync(settingsPath())) {
    return {};
  }
  const settings = parseJson(readFileSync(settingsPath(), "utf-8"));
  return isJsonObject(settings) ? settings : {};
}

/** Changes some settings in the file. The others stay as they are. */
export function rememberSettings(changes: Readonly<Record<string, JsonValue>>): void {
  writeWholeFile(settingsPath(), `${JSON.stringify({ ...readSettingsFile(), ...changes }, null, 2)}\n`);
}

/** The settings now. Each one that is missing or wrong has its default value. */
export function currentSettings(): AppSettings {
  try {
    return readAppSettings(readSettingsFile());
  } catch {
    return readAppSettings({});
  }
}
