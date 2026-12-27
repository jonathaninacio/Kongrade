/**
 * Reads the version of Kongrade. The editor and the patcher have the same one, written in the file "package.json" of
 * the project.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isJsonObject, parseJson } from "../formats/json.ts";

const UNKNOWN_VERSION = "?";

export function readSuiteVersion(projectRoot: string): string {
  try {
    const project = parseJson(readFileSync(join(projectRoot, "package.json"), "utf-8"));
    const version = isJsonObject(project) ? project["version"] : undefined;
    return typeof version === "string" ? version : UNKNOWN_VERSION;
  } catch {
    return UNKNOWN_VERSION;
  }
}
