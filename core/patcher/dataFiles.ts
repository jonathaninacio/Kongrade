/**
 * The files of the game that a patch changes and that are not maps, such as settings, lists and texts.
 *
 * Such a file is a document (BYML), or an archive (SARC) with documents in it. A document in an archive is called a
 * member.
 *
 * ⚠️ A file is changed only when the patcher can write the one of the game back. Before it writes a changed file, it
 * writes the original one again and compares. An archive must have the same bytes. A document must have the same bytes,
 * or at least the same content.
 */

import { isDeepStrictEqual } from "node:util";
import { errorMessage } from "../errorMessage.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import type { BymlArray, BymlHash } from "../formats/byml/bymlTypes.ts";
import { type BymlWriteOptions, writeByml } from "../formats/byml/bymlWriter.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

export type BymlRoot = BymlArray | BymlHash;

/** The alignments that the archives of the game can have. The most usual ones come first. */
const ARCHIVE_ALIGNMENTS = [0x80, 8, 4, 0x10, 0x20, 0x40, 0x100, 0x1000];

/** The document as the game has it. It says how to write the changed one. */
interface OriginalDocument {
  readonly data: Uint8Array;
  readonly root: BymlRoot;
  readonly version: number;
  readonly endianness: "little" | "big";
}

interface OpenDocument {
  readonly file: string;
  readonly member: string | null;
  readonly original: OriginalDocument;
  /** Its content, with the changes made so far. */
  root: BymlRoot;
  isChanged: boolean;
}

interface OpenArchive {
  /** Its members, with the changes made so far. */
  readonly files: Map<string, Uint8Array>;
  readonly hashMultiplier: number;
  readonly alignment: number;
}

export class DataFileStore {
  readonly #source: GameFileSource;
  readonly #documents = new Map<string, OpenDocument>();
  readonly #archives = new Map<string, OpenArchive>();
  /** The archives with a changed member that is not a document. */
  readonly #changedArchives = new Set<string>();

  constructor(source: GameFileSource) {
    this.#source = source;
  }

  /** A document, with the changes made so far. `member` is null when the file itself is the document. */
  getDocument(file: string, member: string | null): BymlRoot {
    return this.#document(file, member).root;
  }

  setDocument(file: string, member: string | null, root: BymlRoot): void {
    const document = this.#document(file, member);
    document.root = root;
    document.isChanged = true;
  }

  has(file: string, member: string | null): boolean {
    return this.#source.has(file) && (member === null || this.#archive(file).files.has(member));
  }

  /** The names of the members of an archive. */
  members(file: string): string[] {
    return [...this.#archive(file).files.keys()];
  }

  /**
   * The bytes of a member, with the changes made so far. It is for the members that are not documents, such as the
   * texts.
   */
  getRawMember(file: string, member: string): Uint8Array {
    const data = this.#archive(file).files.get(member);
    if (data === undefined) {
      throw new Error(`the archive "${file}" has no member "${member}".`);
    }
    return data;
  }

  setRawMember(file: string, member: string, data: Uint8Array): void {
    if (this.#documents.has(documentKey(file, member))) {
      throw new Error(`internal error: "${member}" in "${file}" is already open as a BYML document.`);
    }
    this.#archive(file).files.set(member, data);
    this.#changedArchives.add(file);
  }

  /** The changed files, by their path in the game. They are not compressed. */
  serializeChanged(): Map<string, Uint8Array> {
    const written = new Map<string, Uint8Array>();
    const changedArchives = new Set(this.#changedArchives);
    for (const document of this.#documents.values()) {
      if (!document.isChanged) {
        continue;
      }
      const { file, member, root } = document;
      const data = writeByml(root, writeOptionsOf(document));
      if (member === null) {
        written.set(file, data);
      } else {
        this.#archive(file).files.set(member, data);
        changedArchives.add(file);
      }
    }
    for (const file of changedArchives) {
      const { files, hashMultiplier, alignment } = this.#archive(file);
      written.set(file, writeSarc(files, hashMultiplier, alignment));
    }
    return written;
  }

  #archive(file: string): OpenArchive {
    const open = this.#archives.get(file);
    if (open !== undefined) {
      return open;
    }
    const archive = openArchive(file, this.#source.readFile(file));
    this.#archives.set(file, archive);
    return archive;
  }

  #document(file: string, member: string | null): OpenDocument {
    const key = documentKey(file, member);
    const open = this.#documents.get(key);
    if (open !== undefined) {
      return open;
    }
    if (!this.#source.has(file)) {
      throw new Error(`the game has no file "${file}".`);
    }
    const data = member === null ? this.#source.readFile(file) : this.getRawMember(file, member);
    const { root, version, endianness } = readByml(data);
    if (root === null) {
      throw new Error(`${describeDocument(file, member)} is an empty document.`);
    }
    const document = { file, member, original: { data, root, version, endianness }, root, isChanged: false };
    this.#documents.set(key, document);
    return document;
  }
}

function documentKey(file: string, member: string | null): string {
  return member === null ? file : `${file}\n${member}`;
}

function describeDocument(file: string, member: string | null): string {
  return member === null ? `"${file}"` : `"${member}" in "${file}"`;
}

/** Opens an archive, and finds the alignment that gives the same bytes when it is written again. */
function openArchive(file: string, data: Uint8Array): OpenArchive {
  const { files, hashMultiplier } = readSarc(data);
  const alignment = ARCHIVE_ALIGNMENTS.find((candidate) => Buffer.compare(writeSarc(files, hashMultiplier, candidate), data) === 0);
  if (alignment === undefined) {
    throw new Error(`the archive "${file}" cannot be rewritten exactly as the game's; it is not patched.`);
  }
  return { files: new Map(files), hashMultiplier, alignment };
}

function writeOptionsOf({ file, member, original }: OpenDocument): BymlWriteOptions {
  try {
    return findWriteOptions(original);
  } catch (error: unknown) {
    throw new Error(`${describeDocument(file, member)}: ${errorMessage(error)} It is not patched.`);
  }
}

/**
 * Finds how to write a document back. When two values of a document are the same, the game sometimes writes them only
 * once.
 */
function findWriteOptions({ data, root, version, endianness }: OriginalDocument): BymlWriteOptions {
  const candidates = [false, true].map((shareIdenticalNodes): BymlWriteOptions => ({ version, endianness, shareIdenticalNodes }));
  const exact = candidates.find((options) => Buffer.compare(writeByml(root, options), data) === 0);
  if (exact !== undefined) {
    return exact;
  }
  const shared = { version, endianness, shareIdenticalNodes: true };
  if (!isDeepStrictEqual(readByml(writeByml(root, shared)).root, root)) {
    throw new Error("it cannot be rewritten without changing its content.");
  }
  return shared;
}
