/**
 * The files of a mod in a folder. The contents of the folder go in the "mods" folder of the recomp, while the game is
 * closed.
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";

/** Writes the changed files of the game at their own paths. The folder is emptied first. */
export function writeModFolder({ files, warnings }: PatchResult, folder: string): void {
  rmSync(folder, { recursive: true, force: true });
  for (const [gamePath, data] of files) {
    const target = join(folder, ...gamePath.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  for (const warning of warnings) {
    console.warn(`warning: ${warning}`);
  }
  console.log(`${files.size} files written to ${folder}.`);
}
