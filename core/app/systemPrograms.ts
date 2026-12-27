/**
 * The programs of Windows that the apps run. They are named by their whole path. Named by "tasklist" alone, Windows
 * first looks for it in the current folder, and a program left there by a mod would run in its place.
 */

import { join } from "node:path";

/** The whole path of a program of Windows. */
export function systemProgram(name: "tasklist" | "attrib", env: NodeJS.ProcessEnv = process.env): string {
  return join(env["SystemRoot"] ?? "C:\\Windows", "System32", `${name}.exe`);
}

/**
 * The environment for a program that the apps run. What this program starts by its name alone is never looked for in
 * the current folder.
 */
export function withoutCurrentFolder(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return { ...env, NoDefaultCurrentDirectoryInExePath: "1" };
}
