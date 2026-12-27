/**
 * The link with Claude Code, made by its own command: `claude mcp add` and `claude mcp remove`. Claude Code writes its
 * settings again all the time, so the editor only reads them.
 */

import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { claudeDesktopFolders } from "./claudeDesktop.ts";
import { entryIn, readAppSettings, SERVER_NAME, type ServerStart } from "./editorEntry.ts";
import { runCommand } from "./runCommand.ts";
import { foldersIn, type UserPlaces } from "./userPlaces.ts";

const COMMAND_NAMES = process.platform === "win32" ? ["claude.exe", "claude.cmd"] : ["claude"];
const VERSION_PATTERN = /^\d+(\.\d+)*$/;

export function claudeCodeSettings(places: UserPlaces): string {
  return join(places.claudeConfigDir ?? places.home, ".claude.json");
}

/** The command of Claude Code: the user's own, or the newest one that Claude desktop has. Null when there is none. */
export function claudeCodeCommand(places: UserPlaces): string | null {
  const usualFolders = [...places.path, join(places.home, ".local", "bin")];
  const usualFiles = usualFolders.flatMap((folder) => COMMAND_NAMES.map((name) => join(folder, name)));
  return usualFiles.find((file) => existsSync(file)) ?? newestInClaudeDesktop(places);
}

/** Claude desktop keeps its copies in `claude-code/<version>/<build>/`. */
function newestInClaudeDesktop(places: UserPlaces): string | null {
  const versions = claudeDesktopFolders(places)
    .flatMap((folder) => foldersIn(join(folder, "claude-code"), (name) => VERSION_PATTERN.test(name)))
    .sort((one, other) => compareVersions(basename(other), basename(one)));
  const files = versions.flatMap((version) => foldersIn(version)).map((build) => join(build, COMMAND_NAMES[0] ?? "claude"));
  return files.find((file) => existsSync(file)) ?? null;
}

/** Below zero when `one` is older than `other`: "2.9" is older than "2.10". */
function compareVersions(one: string, other: string): number {
  return one.localeCompare(other, "en", { numeric: true });
}

/** A link to another copy of the editor is replaced. */
export async function linkClaudeCode(command: string, start: ServerStart, env: NodeJS.ProcessEnv): Promise<void> {
  await removeEntry(command, env);
  const options = ["--scope", "user", SERVER_NAME, "-e", `ELECTRON_RUN_AS_NODE=${start.env.ELECTRON_RUN_AS_NODE}`];
  const added = await runCommand(command, ["mcp", "add", ...options, "--", start.command, ...start.args], env);
  if (!added.isDone) {
    throw new Error(`Claude Code could not link the editor: ${added.output}`);
  }
}

/** The command also fails when there was no link. That is not a problem for the user. */
export async function unlinkClaudeCode(command: string, places: UserPlaces, env: NodeJS.ProcessEnv): Promise<void> {
  const removed = await removeEntry(command, env);
  if (!removed.isDone && isLinked(places)) {
    throw new Error(`Claude Code could not unlink the editor: ${removed.output}`);
  }
}

function removeEntry(command: string, env: NodeJS.ProcessEnv): ReturnType<typeof runCommand> {
  return runCommand(command, ["mcp", "remove", "--scope", "user", SERVER_NAME], env);
}

function isLinked(places: UserPlaces): boolean {
  try {
    return entryIn(readAppSettings(claudeCodeSettings(places))) !== undefined;
  } catch {
    return false;
  }
}
