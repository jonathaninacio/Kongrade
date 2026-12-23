/**
 * Copies of the game's saves: made before each install by Kongrade Patcher and before each test
 * in game by Kongrade Editor, and put back from Kongrade Patcher's Parameters (Saves).
 *
 * A copy holds the recomp's "profile/save" and "profile/save-tx" folders as they were (a few megabytes: copied in a
 * moment), in "<install folder>/Kongrade save copies/<date>", with a "copy.json" that says when and why. The ten latest
 * are kept, and the very first one, made before the first mod was installed, is never removed. A copy the same as the
 * latest one is not made again (a test in game after another does not push the older copies out). The recomp's own
 * "profile/save-backup" is left alone.
 */

import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

/** The folders of "profile" that are copied: the saves, and the recomp's work on them. */
const SAVE_FOLDERS = ["save", "save-tx"] as const;
/** How many copies are kept, besides the first. */
export const KEPT_SAVE_COPIES = 10;

export type SaveCopyReason = "install" | "testInGame" | "restore";

export interface SaveCopy {
  /** Its folder's name (its date): what Restore names. */
  readonly name: string;
  /** When it was made (ISO). */
  readonly made: string;
  readonly reason: SaveCopyReason;
  /** The very first copy, before any mod: never removed. */
  readonly first: boolean;
}

export function saveCopiesFolder(installFolder: string): string {
  return join(installFolder, "Kongrade save copies");
}

function profileOf(installFolder: string): string {
  return join(installFolder, "profile");
}

/** The copies, the latest first. */
export function listSaveCopies(installFolder: string): SaveCopy[] {
  const folder = saveCopiesFolder(installFolder);
  if (!existsSync(folder)) {
    return [];
  }
  const copies: SaveCopy[] = [];
  for (const name of readdirSync(folder)) {
    try {
      const facts = JSON.parse(readFileSync(join(folder, name, "copy.json"), "utf-8")) as Partial<SaveCopy>;
      if (typeof facts.made === "string" && (facts.reason === "install" || facts.reason === "testInGame" || facts.reason === "restore")) {
        copies.push({ name, made: facts.made, reason: facts.reason, first: facts.first === true });
      }
    } catch {
      // Not a copy (a folder of the user's): left alone.
    }
  }
  return copies.sort((a, b) => b.made.localeCompare(a.made));
}

/** A fingerprint of the save folders below `root` (their files' paths and contents). */
function fingerprint(root: string): string {
  const hash = createHash("sha256");
  const walk = (folder: string): void => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else {
        hash.update(relative(root, path).replace(/\\/g, "/")).update("\0").update(readFileSync(path)).update("\0");
      }
    }
  };
  for (const name of SAVE_FOLDERS) {
    if (existsSync(join(root, name))) {
      hash.update(`[${name}]`);
      walk(join(root, name));
    }
  }
  return hash.digest("hex");
}

/**
 * Copies the saves now (`reason`: before what). Returns the copy, or null when there are no saves yet or they are the
 * same as the latest copy. Then removes the oldest copies past the ten latest (never the first).
 */
export function copySaves(installFolder: string, reason: SaveCopyReason, now = new Date()): SaveCopy | null {
  const profile = profileOf(installFolder);
  if (!SAVE_FOLDERS.some((name) => existsSync(join(profile, name)))) {
    return null;
  }
  const folder = saveCopiesFolder(installFolder);
  const copies = listSaveCopies(installFolder);
  const latest = copies[0];
  if (latest !== undefined && fingerprint(join(folder, latest.name)) === fingerprint(profile)) {
    return null;
  }
  const stamp = now.toISOString().slice(0, 19).replace("T", " ").replace(/:/g, "-");
  let name = stamp;
  for (let more = 2; existsSync(join(folder, name)); more++) {
    name = `${stamp} (${more})`;
  }
  const copy: SaveCopy = { name, made: now.toISOString(), reason, first: copies.length === 0 };
  const target = join(folder, name);
  const writing = `${target}.copying`;
  rmSync(writing, { recursive: true, force: true });
  mkdirSync(writing, { recursive: true });
  for (const saves of SAVE_FOLDERS) {
    if (existsSync(join(profile, saves))) {
      cpSync(join(profile, saves), join(writing, saves), { recursive: true });
    }
  }
  writeFileSync(join(writing, "copy.json"), `${JSON.stringify({ made: copy.made, reason, first: copy.first }, null, 2)}\n`, "utf-8");
  renameSync(writing, target);
  for (const old of [copy, ...copies].filter((one) => !one.first).slice(KEPT_SAVE_COPIES)) {
    rmSync(join(folder, old.name), { recursive: true, force: true });
  }
  return copy;
}

/**
 * Puts the copy `name` back as the game's saves (the game closed). The saves as they are now are copied first, so
 * that a restore can be undone.
 */
export function restoreSaves(installFolder: string, name: string, now = new Date()): void {
  const copy = listSaveCopies(installFolder).find((one) => one.name === name);
  if (copy === undefined) {
    throw new Error(`There is no save copy "${name}".`);
  }
  const source = join(saveCopiesFolder(installFolder), copy.name);
  copySaves(installFolder, "restore", now);
  const profile = profileOf(installFolder);
  for (const saves of SAVE_FOLDERS) {
    rmSync(join(profile, saves), { recursive: true, force: true });
    if (existsSync(join(source, saves))) {
      cpSync(join(source, saves), join(profile, saves), { recursive: true });
    }
  }
}
