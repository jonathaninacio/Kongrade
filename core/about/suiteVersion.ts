/**
 * The version of Kongrade Editor and Kongrade Patcher: one project, one version, its package.json's ("?" when it
 * cannot be read). Electron's own version would be its version when run from build/. Shown in About (core/about/about.ts).
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

export function readSuiteVersion(projectRoot: string): string {
  try {
    const version: unknown = (JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf-8")) as Record<string, unknown>)["version"];
    return typeof version === "string" ? version : "?";
  } catch {
    return "?";
  }
}
