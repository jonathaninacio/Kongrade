/**
 * What the patcher remembers from one start to the next: the mods of the list in their order, and the mods that the
 * game has. It is all in one file.
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { isJsonList, isJsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import { findUnsafeNameReason } from "../../core/formats/zip/fileNames.ts";

export const STATE_FILE_NAME = "patcher-state.json";
const STATE_FORMAT = "kongrade-patcher-state";
const STATE_VERSION = 1;

/** A mod of the list. */
export interface LibraryEntry {
  /** The name space of the mod. All its versions have the same one. */
  readonly id: string;
  /** The name of its file, in the folder of the imported mods. */
  readonly file: string;
  /** The fingerprint of this file. */
  readonly sha256: string;
}

/** The version of a mod that the game has. */
export interface InstalledRecord {
  readonly sha256: string;
  readonly version: string | null;
}

export interface LibraryState {
  readonly mods: readonly LibraryEntry[];
  /** By the id of the mod. The mandatory mod is here too. */
  readonly installed: ReadonlyMap<string, InstalledRecord>;
}

/** Without a file, the list is empty. A file that is not the one of the patcher is an error. */
export function readLibraryState(path: string): LibraryState {
  if (!existsSync(path)) {
    return { mods: [], installed: new Map() };
  }
  const json = readStateFile(path);
  if (!isJsonObject(json) || json["format"] !== STATE_FORMAT) {
    throw new Error(`"${path}" is not a state file of Kongrade Patcher.`);
  }
  return { mods: readEntries(json["mods"]), installed: readInstalled(json["installed"]) };
}

export function writeLibraryState(path: string, { mods, installed }: LibraryState): void {
  mkdirSync(dirname(path), { recursive: true });
  writeWholeFile(path, `${JSON.stringify({ format: STATE_FORMAT, version: STATE_VERSION, mods, installed: Object.fromEntries(installed) }, null, 2)}\n`);
}

function readStateFile(path: string): JsonValue {
  try {
    return parseJson(readFileSync(path, "utf-8"));
  } catch (error: unknown) {
    throw new Error(`Kongrade Patcher's state file "${path}" cannot be read: ${errorMessage(error)}`);
  }
}

/** An entry that is not right is left out. */
function readEntries(json: JsonValue | undefined): LibraryEntry[] {
  return (isJsonList(json) ? json : []).flatMap((entry) => {
    const { id, file, sha256 } = isJsonObject(entry) ? entry : {};
    return typeof id === "string" && typeof file === "string" && typeof sha256 === "string" && isPlainFileName(file) ? [{ id, file, sha256 }] : [];
  });
}

/** Someone can change the state file by hand. The name of a mod's file must not lead to another folder. */
function isPlainFileName(name: string): boolean {
  return !name.includes("/") && findUnsafeNameReason(name) === null;
}

function readInstalled(json: JsonValue | undefined): Map<string, InstalledRecord> {
  const records = Object.entries(isJsonObject(json) ? json : {}).flatMap(([id, record]): [string, InstalledRecord][] => {
    const { sha256, version } = isJsonObject(record) ? record : {};
    return typeof sha256 === "string" && (typeof version === "string" || version === null) ? [[id, { sha256, version }]] : [];
  });
  return new Map(records);
}
