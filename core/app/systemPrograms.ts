/**
 * The programs of Windows the apps run (the task list, a folder's attributes). Named by "tasklist" alone, Windows first
 * looks for it in the current folder: a program of that name left beside a mod would run in its place.
 */

import { join } from "node:path";

/** A program of Windows by its whole path. */
export function systemProgram(name: "tasklist" | "attrib", env: NodeJS.ProcessEnv = process.env): string {
  return join(env["SystemRoot"] ?? "C:\\Windows", "System32", `${name}.exe`);
}

/**
 * The environment of a program run by the apps, itself given by its whole path: what this program then starts by its
 * name alone is never looked for in the current folder.
 */
export function withoutCurrentFolder(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return { ...env, NoDefaultCurrentDirectoryInExePath: "1" };
}
