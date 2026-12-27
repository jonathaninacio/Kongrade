/** Runs the command of an AI app, and gives what it wrote. */

import { execFile } from "node:child_process";
import { withoutCurrentFolder } from "../../../core/app/systemPrograms.ts";

const LONGEST_RUN_IN_MILLISECONDS = 60_000;

export interface CommandResult {
  readonly isDone: boolean;
  readonly output: string;
}

/** Windows runs a ".cmd" file through its own command line. Each word is then put between quotes. */
export async function runCommand(command: string, args: readonly string[], env: NodeJS.ProcessEnv): Promise<CommandResult> {
  const shell = command.toLowerCase().endsWith(".cmd");
  const program = shell ? quoted(command) : command;
  const words = shell ? args.map(quoted) : args;
  const options = { env: withoutCurrentFolder(env), timeout: LONGEST_RUN_IN_MILLISECONDS, windowsHide: true, shell };
  return new Promise((resolve) => {
    execFile(program, words, options, (error, stdout, stderr) => resolve({ isDone: error === null, output: `${stdout}${stderr}`.trim() }));
  });
}

/** Between quotes, a path stays whole when it has a space or a "&". */
function quoted(word: string): string {
  if (/["%\r\n]/.test(word)) {
    throw new Error(`The path "${word}" holds a character that a Windows command cannot take: move the folder, or rename it.`);
  }
  return `"${word}"`;
}
