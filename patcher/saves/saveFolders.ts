/**
 * The folders where the recomp keeps the saves of the game.
 */

import { createHash, type Hash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** In the folder "profile" of the recomp: the saves, and the ones that it is writing. */
export const SAVE_FOLDERS = ["save", "save-tx"] as const;

export function hasSaves(profile: string): boolean {
  return SAVE_FOLDERS.some((folder) => existsSync(join(profile, folder)));
}

/** Two folders have the same fingerprint when their saves are the same. */
export function savesFingerprint(profile: string): string {
  const hash = createHash("sha256");
  for (const folder of SAVE_FOLDERS) {
    if (existsSync(join(profile, folder))) {
      hash.update(`[${folder}]`);
      addFiles(hash, profile, join(profile, folder));
    }
  }
  return hash.digest("hex");
}

/** Adds the path and the content of each file. "\0" separates them. */
function addFiles(hash: Hash, profile: string, folder: string): void {
  for (const name of readdirSync(folder).sort()) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      addFiles(hash, profile, path);
    } else {
      hash.update(relative(profile, path).replaceAll("\\", "/")).update("\0").update(readFileSync(path)).update("\0");
    }
  }
}
