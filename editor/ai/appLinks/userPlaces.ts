/**
 * Where the apps of the user keep their files. The places are given to the readers, so that tests use folders of their
 * own.
 */

import { existsSync, readdirSync } from "node:fs";
import { isAbsolute, join } from "node:path";

/** The names are those of Windows. A folder that the computer does not have is an empty text. */
export interface UserPlaces {
  readonly appData: string;
  readonly localAppData: string;
  readonly home: string;
  /** The folder of Claude Code's settings, when the user moved it. Null: it is in `home`. */
  readonly claudeConfigDir: string | null;
  /** The folders where the computer looks for a command. */
  readonly path: readonly string[];
}

export function userPlaces(env: NodeJS.ProcessEnv, home: string): UserPlaces {
  const configDir = env["CLAUDE_CONFIG_DIR"] ?? "";
  const separator = process.platform === "win32" ? ";" : ":";
  return {
    appData: env["APPDATA"] ?? "",
    localAppData: env["LOCALAPPDATA"] ?? "",
    home,
    claudeConfigDir: configDir === "" ? null : configDir,
    path: (env["PATH"] ?? env["Path"] ?? "").split(separator).filter((folder) => isAbsolute(folder)),
  };
}

/** The folders in `parent` whose name matches. None when `parent` is missing or cannot be read. */
export function foldersIn(parent: string, matches: (name: string) => boolean = () => true): readonly string[] {
  if (!isAbsolute(parent) || !existsSync(parent)) {
    return [];
  }
  try {
    const entries = readdirSync(parent, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && matches(entry.name)).map(({ name }) => join(parent, name));
  } catch {
    return [];
  }
}
