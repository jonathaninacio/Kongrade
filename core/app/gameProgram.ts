/**
 * The program of the game, and whether it runs. Nothing is installed while it does.
 */

import { execFile } from "node:child_process";
import { systemProgram } from "./systemPrograms.ts";

/** The name of the recomp's program, in its folder. */
export const GAME_PROGRAM = "dkb.exe";

/** True while the game runs. Only Windows says it, in its list of programs: elsewhere the answer is always false. */
export function gameRunning(): Promise<boolean> {
  if (process.platform !== "win32") {
    return Promise.resolve(false);
  }
  const onlyTheGame = ["/FI", `IMAGENAME eq ${GAME_PROGRAM}`, "/NH", "/FO", "CSV"];
  return new Promise((done) => {
    execFile(systemProgram("tasklist"), onlyTheGame, { windowsHide: true }, (error, output) => {
      done(error === null && output.toLowerCase().includes(`"${GAME_PROGRAM}"`));
    });
  });
}
