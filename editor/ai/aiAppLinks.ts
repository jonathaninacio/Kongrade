/**
 * Links the editor's MCP server (editor/ai/mcpServer.ts) to the user's AI app, in one click of the Parameters' "AI
 * assistant". Each link is one entry, "kongrade-editor", in
 * the AI app's own settings: nothing else of them changes, and Unlink takes the entry away.
 *
 * - Claude desktop: its `claude_desktop_config.json`, `mcpServers`. Read, changed and written whole (a copy kept first,
 *   next to it: `.kongrade-backup`); a file that cannot be read is never written. Where the file is: `%APPDATA%\Claude`
 *   (the classic install), or the Store install's own copy of that folder (`Packages\Claude_*\LocalCache\Roaming`), or
 *   the folder the app moved its data to (`%LOCALAPPDATA%\Claude-Data\<folder>`, seen 2026-12-19): the file found the
 *   most recently changed.
 * - Claude Code: its own command, `claude mcp add --scope user` (and `claude mcp remove`): its `.claude.json` is
 *   rewritten all the time by Claude Code itself, so the editor never writes it; it only reads the entry: is
 *   it there, and does it start this copy of the editor. The command is found on the PATH, in `~/.local/bin`, or the one
 *   Claude desktop brings (the newest version).
 *
 * Node only (the editor's main process); the places are given, so the tests use their own folders.
 */

import { execFile } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { withoutCurrentFolder } from "../../core/app/systemPrograms.ts";
import type { AiApp, AiAppLinkState, AiAppsView } from "../viewer/aiAppTypes.ts";
import { AI_APPS } from "../viewer/aiAppTypes.ts";

/** The entry's name in the AI app's settings. */
export const SERVER_NAME = "kongrade-editor";

/** How an AI app starts the server: the editor's Electron run as Node, on the built server (no Node.js to install). */
export interface ServerStart {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: { readonly ELECTRON_RUN_AS_NODE: "1" };
}

export function serverStart(electron: string, projectRoot: string): ServerStart {
  return { command: electron, args: [join(projectRoot, "build", "editor", "ai", "mcpServer.js")], env: { ELECTRON_RUN_AS_NODE: "1" } };
}

/** Where the user's apps keep their files (Windows names; empty strings where there is none). */
export interface UserPlaces {
  readonly appData: string;
  readonly localAppData: string;
  readonly home: string;
  /** Claude Code's settings folder when moved (CLAUDE_CONFIG_DIR), else null: the home. */
  readonly claudeConfigDir: string | null;
  /** The PATH's folders. */
  readonly path: readonly string[];
}

export function userPlaces(env: NodeJS.ProcessEnv, home: string): UserPlaces {
  const configDir = env["CLAUDE_CONFIG_DIR"];
  return {
    appData: env["APPDATA"] ?? "",
    localAppData: env["LOCALAPPDATA"] ?? "",
    home,
    claudeConfigDir: configDir === undefined || configDir === "" ? null : configDir,
    path: (env["PATH"] ?? env["Path"] ?? "").split(process.platform === "win32" ? ";" : ":").filter((folder) => isAbsolute(folder)),
  };
}

function folders(parent: string, match: (name: string) => boolean): string[] {
  if (parent === "" || !existsSync(parent)) {
    return [];
  }
  try {
    return readdirSync(parent, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && match(entry.name))
      .map((entry) => join(parent, entry.name));
  } catch {
    return [];
  }
}

const CLAUDE_DESKTOP_FILE = "claude_desktop_config.json";

/** Claude desktop's folders that may hold its settings, in the order a new file is made in. */
function claudeDesktopFolders(places: UserPlaces): string[] {
  return [
    ...folders(join(places.localAppData, "Claude-Data"), () => true),
    ...folders(join(places.localAppData, "Packages"), (name) => name.startsWith("Claude_")).map((folder) => join(folder, "LocalCache", "Roaming", "Claude")),
    join(places.appData, "Claude"),
  ].filter((folder) => folder !== "Claude" && existsSync(folder));
}

/** Claude desktop's settings file: the one found the most recently changed, else a new one in its folder; null: no Claude desktop. */
export function claudeDesktopSettings(places: UserPlaces): string | null {
  const found = claudeDesktopFolders(places);
  const files = found.map((folder) => join(folder, CLAUDE_DESKTOP_FILE)).filter((file) => existsSync(file));
  if (files.length > 0) {
    return files.reduce((newest, file) => (statSync(file).mtimeMs > statSync(newest).mtimeMs ? file : newest));
  }
  const folder = found[0];
  return folder === undefined ? null : join(folder, CLAUDE_DESKTOP_FILE);
}

/** "2.1.352" before "2.1.347", "2.10" after "2.9". */
function newerVersion(a: string, b: string): number {
  const parts = (version: string): number[] => version.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const [left, right] = [parts(a), parts(b)];
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (right[index] ?? 0) - (left[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

/** Claude Code's command: on the PATH, in ~/.local/bin, else the newest one Claude desktop brings; null when none. */
export function claudeCodeCommand(places: UserPlaces): string | null {
  const names = process.platform === "win32" ? ["claude.exe", "claude.cmd"] : ["claude"];
  for (const folder of [...places.path, join(places.home, ".local", "bin")]) {
    for (const name of names) {
      const file = join(folder, name);
      if (existsSync(file)) {
        return file;
      }
    }
  }
  // Claude desktop's own: <its folder>/claude-code/<version>/<build>/claude.exe.
  const brought = claudeDesktopFolders(places).flatMap((folder) =>
    folders(join(folder, "claude-code"), (name) => /^\d+(\.\d+)*$/.test(name)).flatMap((version) =>
      folders(version, () => true)
        .map((build) => ({ version: basename(version), file: join(build, names[0] ?? "claude") }))
        .filter(({ file }) => existsSync(file)),
    ),
  );
  brought.sort((a, b) => newerVersion(a.version, b.version));
  return brought[0]?.file ?? null;
}

function claudeCodeSettings(places: UserPlaces): string {
  return join(places.claudeConfigDir ?? places.home, ".claude.json");
}

/** The settings as JSON, or null when the file is missing; throws when it cannot be read as an object. */
function readSettings(file: string): Record<string, unknown> | null {
  if (!existsSync(file)) {
    return null;
  }
  const value: unknown = JSON.parse(readFileSync(file, "utf-8"));
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("not a JSON object");
  }
  return value as Record<string, unknown>;
}

/** The editor's entry in an AI app's settings, or undefined. */
function entryOf(settings: Record<string, unknown> | null): unknown {
  const servers = settings?.["mcpServers"];
  return typeof servers === "object" && servers !== null ? (servers as Record<string, unknown>)[SERVER_NAME] : undefined;
}

/** Whether an entry starts this very copy of the editor: the same program on the same server file, however written. */
function startsThisCopy(entry: unknown, start: ServerStart): boolean {
  const { command, args } = (typeof entry === "object" && entry !== null ? entry : {}) as { command?: unknown; args?: unknown };
  const written: readonly unknown[] = [command, ...(Array.isArray(args) ? (args as unknown[]) : [])];
  const expected = [start.command, ...start.args];
  const file = (path: string): string => (process.platform === "win32" ? resolve(path).toLowerCase() : resolve(path));
  return written.length === expected.length && written.every((word, index) => typeof word === "string" && file(word) === file(expected[index] ?? ""));
}

function stateOf(file: string | null, found: boolean, start: ServerStart): AiAppLinkState {
  if (!found) {
    return "absent";
  }
  try {
    const entry = file === null ? undefined : entryOf(readSettings(file));
    return entry === undefined ? "found" : startsThisCopy(entry, start) ? "linked" : "elsewhere";
  } catch {
    return "found";
  }
}

export function aiAppsView(places: UserPlaces, start: ServerStart): AiAppsView {
  const desktop = claudeDesktopSettings(places);
  const state: Record<AiApp, AiAppLinkState> = {
    claudeDesktop: stateOf(desktop, desktop !== null, start),
    claudeCode: stateOf(claudeCodeSettings(places), claudeCodeCommand(places) !== null, start),
  };
  return {
    apps: AI_APPS.map((app) => ({ app, state: state[app] })),
    settings: `"${SERVER_NAME}": ${JSON.stringify({ command: start.command, args: start.args, env: start.env }, null, 2)}`,
  };
}

/** Claude desktop's settings with the entry set (start) or taken away (null): a copy of the file kept first. */
export function changeClaudeDesktop(file: string, start: ServerStart | null): void {
  let settings: Record<string, unknown> | null;
  try {
    settings = readSettings(file);
  } catch {
    throw new Error(`Claude desktop's settings (${file}) could not be read: nothing was changed.`);
  }
  const servers = { ...((settings?.["mcpServers"] as Record<string, unknown> | undefined) ?? {}) };
  if (start === null) {
    if (!(SERVER_NAME in servers)) {
      return;
    }
    delete servers[SERVER_NAME];
  } else {
    servers[SERVER_NAME] = { command: start.command, args: start.args, env: start.env };
  }
  if (settings !== null) {
    copyFileSync(file, `${file}.kongrade-backup`);
  }
  const temporary = `${file}.kongrade-saving`;
  writeFileSync(temporary, `${JSON.stringify({ ...(settings ?? {}), mcpServers: servers }, null, 2)}\n`, "utf-8");
  renameSync(temporary, file);
}

/** A word of a Windows command line, kept whole whatever it holds (a folder's name may have a space or a "&"). */
function quoted(word: string): string {
  if (/["%\r\n]/.test(word)) {
    throw new Error(`The path "${word}" holds a character that a Windows command cannot take: move the folder, or rename it.`);
  }
  return `"${word}"`;
}

/** Runs a command; exported for its tests. A ".cmd" needs Windows' own command line, where each word is quoted. */
export async function run(command: string, args: readonly string[], env: NodeJS.ProcessEnv): Promise<{ ok: boolean; output: string }> {
  const shell = command.toLowerCase().endsWith(".cmd");
  const [program, ...words] = shell ? [command, ...args].map(quoted) : [command, ...args];
  return new Promise((done) => {
    execFile(program ?? command, words, { env: withoutCurrentFolder(env), timeout: 60_000, windowsHide: true, shell }, (error, stdout, stderr) =>
      done({ ok: error === null, output: `${stdout}${stderr}`.trim() }),
    );
  });
}

/** Links (start) or unlinks (null) an AI app; throws with a sentence for the user when it could not. */
export async function changeAiAppLink(app: AiApp, places: UserPlaces, start: ServerStart | null, env: NodeJS.ProcessEnv): Promise<void> {
  if (app === "claudeDesktop") {
    const file = claudeDesktopSettings(places);
    if (file === null) {
      throw new Error("Claude desktop was not found on this computer.");
    }
    changeClaudeDesktop(file, start);
    return;
  }
  const command = claudeCodeCommand(places);
  if (command === null) {
    throw new Error("Claude Code was not found on this computer.");
  }
  // Its own command; "remove" first, so that a link to another copy of the editor is replaced.
  const removed = await run(command, ["mcp", "remove", "--scope", "user", SERVER_NAME], env);
  if (start === null) {
    if (!removed.ok && entryOf(readSettingsOrNull(claudeCodeSettings(places))) !== undefined) {
      throw new Error(`Claude Code could not unlink the editor: ${removed.output}`);
    }
    return;
  }
  const added = await run(command, ["mcp", "add", "--scope", "user", SERVER_NAME, "-e", "ELECTRON_RUN_AS_NODE=1", "--", start.command, ...start.args], env);
  if (!added.ok) {
    throw new Error(`Claude Code could not link the editor: ${added.output}`);
  }
}

function readSettingsOrNull(file: string): Record<string, unknown> | null {
  try {
    return readSettings(file);
  } catch {
    return null;
  }
}
