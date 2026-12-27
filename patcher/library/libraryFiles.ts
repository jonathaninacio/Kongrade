/**
 * The files of the imported mods. The patcher has its own copy of each one, so a mod stays in the list when the user
 * moves or deletes the file that they imported.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type BnzmapPackage, readBnzmap, readBnzmapHeader } from "../../core/bnzmap/bnzmapPackage.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { remember } from "../../core/remember.ts";
import type { LibraryEntry } from "./libraryState.ts";

/** What could be read of a mod of the list. */
export interface ReadMod {
  /** Null when nothing could be read. With a problem, it only has what comes before the operations. */
  readonly patch: BnzonPatch | null;
  readonly preview: Uint8Array | null;
  /** Why this version of the patcher cannot install the mod. Null when it can. */
  readonly problem: string | null;
}

/** The part of the name of a mod that its file has. */
const LONGEST_NAME = 40;
/** The part of the fingerprint that makes the name of each file different. */
const FINGERPRINT_LENGTH = 12;

export class LibraryFiles {
  readonly folder: string;
  /** The mods that were already read, by their fingerprint. */
  readonly #read = new Map<string, ReadMod>();

  constructor(folder: string) {
    this.folder = folder;
  }

  pathOf({ file }: LibraryEntry): string {
    return join(this.folder, file);
  }

  has(entry: LibraryEntry): boolean {
    return existsSync(this.pathOf(entry));
  }

  add(bytes: Uint8Array, { idNamespace, name }: BnzonPatch): LibraryEntry {
    const sha256 = sha256Of(bytes);
    const entry = { id: idNamespace, file: fileNameOf(name, sha256), sha256 };
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(this.pathOf(entry), bytes);
    return entry;
  }

  remove(entry: LibraryEntry): void {
    rmSync(this.pathOf(entry), { force: true });
  }

  read(entry: LibraryEntry): ReadMod {
    return remember(this.#read, entry.sha256, () => readMod(readFileSync(this.pathOf(entry))));
  }

  /** The whole package, with the files that go with the patch. They can be large, so they are not kept in memory. */
  open(entry: LibraryEntry): BnzmapPackage {
    return readBnzmap(readFileSync(this.pathOf(entry)));
  }
}

export function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** A name with plain letters only, whatever the name of the mod is. Two different files never have the same name. */
function fileNameOf(name: string, sha256: string): string {
  const plain = name
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LONGEST_NAME);
  return `${plain === "" ? "mod" : plain}-${sha256.slice(0, FINGERPRINT_LENGTH)}.bnzmap`;
}

/** A mod that was made for another version of Kongrade is still shown, with what can be read of it. */
function readMod(bytes: Uint8Array): ReadMod {
  try {
    const { patch, preview } = readBnzmap(bytes);
    return { patch, preview, problem: null };
  } catch (error: unknown) {
    return { ...readHeader(bytes), problem: errorMessage(error) };
  }
}

function readHeader(bytes: Uint8Array): Pick<ReadMod, "patch" | "preview"> {
  try {
    return readBnzmapHeader(bytes);
  } catch {
    return { patch: null, preview: null };
  }
}
