/**
 * The settings of the patcher, in a file of its own folder.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import { isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import { findGameInstallFolder } from "../../core/game/gameInstallation.ts";
import { projectRoot } from "./program.ts";

/** The settings that are yes or no. They are "no" until they are written. */
type YesOrNo = "disclaimerAccepted" | "riskyMode" | "modatoryLeftOut";

interface PatcherSettings extends Readonly<Partial<Record<YesOrNo, boolean>>> {
  readonly recompInstallFolder?: string;
}

function settingsPath(): string {
  return join(app.getPath("userData"), "settings.json");
}

/** Empty when there is no file yet, or when the file cannot be read. */
function readSettings(): JsonObject {
  try {
    const settings = parseJson(readFileSync(settingsPath(), "utf-8"));
    return isJsonObject(settings) ? settings : {};
  } catch {
    return {};
  }
}

/** Changes some settings in the file. The others stay as they are. */
export function rememberSettings(changes: PatcherSettings): void {
  const settings: Readonly<Record<string, JsonValue | undefined>> = { ...readSettings(), ...changes };
  writeWholeFile(settingsPath(), `${JSON.stringify(settings, null, 2)}\n`);
}

export function isSet(setting: YesOrNo): boolean {
  return readSettings()[setting] === true;
}

/** True when the install leaves the mandatory mod out. Only the risky mode allows it. */
export function modatoryLeftOut(): boolean {
  return isSet("riskyMode") && isSet("modatoryLeftOut");
}

/** The folder of the game: the one that the user chose, or else the one that is found. Null when there is none. */
export function findInstallFolder(): string | null {
  const chosen = readSettings()["recompInstallFolder"];
  if (typeof chosen === "string" && chosen !== "") {
    return chosen;
  }
  try {
    return findGameInstallFolder(projectRoot, process.env);
  } catch {
    return null;
  }
}
