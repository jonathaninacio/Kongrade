/**
 * The data files of the game that a patch changes (files that are not maps): settings, lists, camera files. A data
 * file is a BYML document, or a SARC archive of BYML documents (its "members").
 *
 * A file is only changed when the patcher can write it back exactly as the game's own: before a changed file is written,
 * its original is rewritten and compared (only for the files a patch changes: reading a big document stays fast). A SARC archive must come back with the same bytes (this also finds its data alignment);
 * a BYML document must come back with the same bytes or, at least, the same content (the game's writer sometimes
 * shares nodes differently). Otherwise the patcher refuses to touch the file.
 */

import { isDeepStrictEqual } from "node:util";
import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml, type BymlWriteOptions } from "../formats/byml/bymlWriter.ts";
import type { BymlArray, BymlHash } from "../formats/byml/bymlTypes.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

export type BymlRoot = BymlArray | BymlHash;

/** The data alignments tried to rewrite a game archive exactly (the game uses 0x80 for most, 8 for actor packs). */
const ARCHIVE_ALIGNMENTS = [0x80, 8, 4, 0x10, 0x20, 0x40, 0x100, 0x1000];

interface LoadedDocument {
  root: BymlRoot;
  /** The document as the game has it, to find how to write it back. */
  readonly original: { readonly data: Uint8Array; readonly root: BymlRoot; readonly version: number; readonly endianness: "little" | "big" };
  readonly where: string;
  changed: boolean;
}

interface LoadedArchive {
  readonly files: Map<string, Uint8Array>;
  readonly hashMultiplier: number;
  readonly alignment: number;
}

/** The way to write a document back: the same bytes if possible, else the same content. */
function findWriteOptions(data: Uint8Array, root: BymlRoot, version: number, endianness: "little" | "big"): BymlWriteOptions {
  const candidates: BymlWriteOptions[] = [
    { version, endianness, shareIdenticalNodes: false },
    { version, endianness, shareIdenticalNodes: true },
  ];
  for (const options of candidates) {
    if (Buffer.compare(writeByml(root, options), data) === 0) {
      return options;
    }
  }
  const shared = { version, endianness, shareIdenticalNodes: true };
  if (isDeepStrictEqual(readByml(writeByml(root, shared)).root, root)) {
    return shared;
  }
  throw new Error("it cannot be rewritten without changing its content.");
}

function key(file: string, member: string | null): string {
  return member === null ? file : `${file}\n${member}`;
}

export class DataFileStore {
  private readonly source: GameFileSource;
  private readonly documents = new Map<string, LoadedDocument>();
  private readonly archives = new Map<string, LoadedArchive>();
  /** Archives whose members were replaced as raw bytes (files that are not BYML, such as message files). */
  private readonly rawChangedArchives = new Set<string>();

  constructor(source: GameFileSource) {
    this.source = source;
  }

  /** The current content of a document (with the changes made so far). */
  getDocument(file: string, member: string | null): BymlRoot {
    return this.load(file, member).root;
  }

  setDocument(file: string, member: string | null, root: BymlRoot): void {
    const document = this.load(file, member);
    document.root = root;
    document.changed = true;
  }

  /** True when the game has this file (and, for a member, when the archive holds it). */
  has(file: string, member: string | null): boolean {
    if (!this.source.has(file)) {
      return false;
    }
    return member === null || this.archive(file).files.has(member);
  }

  /** The member names of an archive of the game. */
  members(file: string): string[] {
    return [...this.archive(file).files.keys()];
  }

  /** The bytes of an archive member that is not a BYML document (with the changes made so far). */
  getRawMember(file: string, member: string): Uint8Array {
    const data = this.archive(file).files.get(member);
    if (data === undefined) {
      throw new Error(`the archive "${file}" has no member "${member}".`);
    }
    return data;
  }

  setRawMember(file: string, member: string, data: Uint8Array): void {
    if (this.documents.has(key(file, member))) {
      throw new Error(`internal error: "${member}" in "${file}" is already open as a BYML document.`);
    }
    this.archive(file).files.set(member, data);
    this.rawChangedArchives.add(file);
  }

  /** Every changed file, by game path, not compressed. */
  serializeChanged(): Map<string, Uint8Array> {
    const written = new Map<string, Uint8Array>();
    const changedArchives = new Set<string>(this.rawChangedArchives);
    for (const [documentKey, document] of this.documents) {
      if (!document.changed) {
        continue;
      }
      const [file, member] = documentKey.split("\n");
      if (file === undefined) {
        continue;
      }
      let options: BymlWriteOptions;
      const { original } = document;
      try {
        options = findWriteOptions(original.data, original.root, original.version, original.endianness);
      } catch (error: unknown) {
        throw new Error(`${document.where}: ${error instanceof Error ? error.message : String(error)} It is not patched.`);
      }
      const data = writeByml(document.root, options);
      if (member === undefined) {
        written.set(file, data);
      } else {
        this.archive(file).files.set(member, data);
        changedArchives.add(file);
      }
    }
    for (const file of changedArchives) {
      const archive = this.archive(file);
      written.set(file, writeSarc(archive.files, archive.hashMultiplier, archive.alignment));
    }
    return written;
  }

  private archive(file: string): LoadedArchive {
    let archive = this.archives.get(file);
    if (archive === undefined) {
      const data = this.source.readFile(file);
      const read = readSarc(data);
      const files = new Map(read.files);
      const alignment = ARCHIVE_ALIGNMENTS.find(
        (candidate) => Buffer.compare(writeSarc(files, read.hashMultiplier, candidate), data) === 0,
      );
      if (alignment === undefined) {
        throw new Error(`the archive "${file}" cannot be rewritten exactly as the game's; it is not patched.`);
      }
      archive = { files, hashMultiplier: read.hashMultiplier, alignment };
      this.archives.set(file, archive);
    }
    return archive;
  }

  private load(file: string, member: string | null): LoadedDocument {
    const documentKey = key(file, member);
    let document = this.documents.get(documentKey);
    if (document !== undefined) {
      return document;
    }
    if (!this.source.has(file)) {
      throw new Error(`the game has no file "${file}".`);
    }
    let data: Uint8Array;
    if (member === null) {
      data = this.source.readFile(file);
    } else {
      const memberData = this.archive(file).files.get(member);
      if (memberData === undefined) {
        throw new Error(`the archive "${file}" has no member "${member}".`);
      }
      data = memberData;
    }
    const where = member === null ? `"${file}"` : `"${member}" in "${file}"`;
    const read = readByml(data);
    if (read.root === null) {
      throw new Error(`${where} is an empty document.`);
    }
    const original = { data, root: read.root, version: read.version, endianness: read.endianness };
    document = { root: read.root, original, where, changed: false };
    this.documents.set(documentKey, document);
    return document;
  }
}
