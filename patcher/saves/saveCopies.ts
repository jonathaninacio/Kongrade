/**
 * Copies of the saves of the game. One is made before each install, and before each test in the game. The user can put
 * one back in the Parameters.
 *
 * Each copy is a folder of "Kongrade save copies", named after its date. The latest ones are kept, and the very first
 * one too: it was made before any mod. The recomp also has copies of its own ("save-backup"), and Kongrade leaves them
 * alone.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isJsonObject, parseJson } from "../../core/formats/json.ts";
import { isOneOf } from "../../core/lists.ts";
import type { SaveCopyView } from "../patcherTypes.ts";
import { hasSaves, SAVE_FOLDERS, savesFingerprint } from "./saveFolders.ts";

/** How many copies are kept, without the first one. */
export const KEPT_SAVE_COPIES = 10;

export type SaveCopyReason = SaveCopyView["reason"];

const REASONS: readonly SaveCopyReason[] = ["install", "testInGame", "restore"];
/** In the folder of a copy, the file that says when and why the copy was made. */
const FACTS_FILE_NAME = "copy.json";

function saveCopiesFolder(installFolder: string): string {
  return join(installFolder, "Kongrade save copies");
}

/** The latest copy comes first. */
export function listSaveCopies(installFolder: string): SaveCopyView[] {
  const folder = saveCopiesFolder(installFolder);
  const names = existsSync(folder) ? readdirSync(folder) : [];
  return names.flatMap((name) => readCopy(folder, name) ?? []).sort((a, b) => b.made.localeCompare(a.made));
}

/** Null when the folder is not a copy of Kongrade. */
function readCopy(folder: string, name: string): SaveCopyView | null {
  try {
    const facts = parseJson(readFileSync(join(folder, name, FACTS_FILE_NAME), "utf-8"));
    const { made, reason, first } = isJsonObject(facts) ? facts : {};
    return typeof made === "string" && isOneOf(REASONS, reason) ? { name, made, reason, first: first === true } : null;
  } catch {
    return null;
  }
}

/**
 * Copies the saves, then removes the oldest copies. Gives null when there is no save, or when the latest copy has the
 * same ones.
 */
export function copySaves(installFolder: string, reason: SaveCopyReason, now = new Date()): SaveCopyView | null {
  const copy = addCopy(installFolder, reason, now);
  removeOldCopies(installFolder);
  return copy;
}

/**
 * Puts the copy `name` back. The saves of now are copied first, so that the user can undo it. The game must be closed.
 */
export function restoreSaves(installFolder: string, name: string, now = new Date()): void {
  if (!listSaveCopies(installFolder).some((copy) => copy.name === name)) {
    throw new Error(`There is no save copy "${name}".`);
  }
  const [profile, copy] = [profileOf(installFolder), join(saveCopiesFolder(installFolder), name)];
  addCopy(installFolder, "restore", now);
  SAVE_FOLDERS.forEach((folder) => removeFolder(join(profile, folder)));
  copySaveFolders(copy, profile);
  // The copy that was put back can be the oldest one, so it is only removed now.
  removeOldCopies(installFolder);
}

function addCopy(installFolder: string, reason: SaveCopyReason, now: Date): SaveCopyView | null {
  const [profile, folder] = [profileOf(installFolder), saveCopiesFolder(installFolder)];
  const copies = listSaveCopies(installFolder);
  const [latest] = copies;
  if (!hasSaves(profile) || (latest !== undefined && savesFingerprint(join(folder, latest.name)) === savesFingerprint(profile))) {
    return null;
  }
  const copy = { name: freeName(folder, now), made: now.toISOString(), reason, first: copies.length === 0 };
  writeCopy(profile, folder, copy);
  return copy;
}

function removeOldCopies(installFolder: string): void {
  const copies = listSaveCopies(installFolder).filter(({ first }) => !first);
  copies.slice(KEPT_SAVE_COPIES).forEach(({ name }) => removeFolder(join(saveCopiesFolder(installFolder), name)));
}

function profileOf(installFolder: string): string {
  return join(installFolder, "profile");
}

/** The folder has another name until the copy is complete. */
function writeCopy(profile: string, folder: string, { name, made, reason, first }: SaveCopyView): void {
  const target = join(folder, name);
  const unfinished = `${target}.copying`;
  removeFolder(unfinished);
  mkdirSync(unfinished, { recursive: true });
  copySaveFolders(profile, unfinished);
  writeFileSync(join(unfinished, FACTS_FILE_NAME), `${JSON.stringify({ made, reason, first }, null, 2)}\n`);
  renameSync(unfinished, target);
}

function copySaveFolders(from: string, to: string): void {
  for (const folder of SAVE_FOLDERS) {
    if (existsSync(join(from, folder))) {
      cpSync(join(from, folder), join(to, folder), { recursive: true });
    }
  }
}

/** The length of "2026-12-14T10:05:00". What comes after it in the text of a date is not needed. */
const DATE_AND_TIME_LENGTH = 19;

/** The date, such as "2026-12-14 10-05-00", with a number when two copies are made in the same second. */
function freeName(folder: string, now: Date): string {
  const date = now.toISOString().slice(0, DATE_AND_TIME_LENGTH).replace("T", " ").replace(/:/g, "-");
  let name = date;
  for (let number = 2; existsSync(join(folder, name)); number++) {
    name = `${date} (${number})`;
  }
  return name;
}

function removeFolder(folder: string): void {
  rmSync(folder, { recursive: true, force: true });
}
