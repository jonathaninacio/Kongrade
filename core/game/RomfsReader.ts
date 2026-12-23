/**
 * Reads game files from the recomp's packed RomFS ("romfs" folder of the install folder), and from the game's add-on
 * content when the user has it ("aoc-<n>" folders: DK Island's ground, among others).
 *
 * The recomp stores all game files in one big file, "romfs.bin", and lists them in "index.json": for each file, its
 * path (for example "StageData/RaceLevelStage.alsarc.zs"), its offset in "romfs.bin" and its size. Files whose name
 * ends with ".zs" are compressed with Zstandard. The add-on content has its own "romfs.bin", listed in a binary
 * "aoc-index.bin" (`parseAddOnIndex`). Its files are added to the game's: none of them is in "romfs" (2026-12-16);
 * were one there, the base game's copy would be the one read.
 */

import { closeSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import { decompressZstd } from "../formats/zstd.ts";
import { ZSTD_HEADER_BYTES, zstdFrameContentSize } from "../formats/zstdFrameSize.ts";
import { ADD_ON_DATA_FILE, ADD_ON_INDEX_FILE, type GameInstallation } from "./gameInstallation.ts";

export interface RomfsEntry {
  readonly path: string;
  readonly offset: number;
  readonly size: number;
}

/** A game file, and the packed file ("romfs.bin" of the game or of its add-on content) that holds it. */
interface StoredEntry extends RomfsEntry {
  readonly dataPath: string;
}

/** "aoc-index.bin": its first bytes, its header's size and one file's entry size. */
const ADD_ON_INDEX_MAGIC = "TOTKRFS1";
const ADD_ON_HEADER_BYTES = 0x18;
const ADD_ON_ENTRY_BYTES = 24;

const COMPRESSED_SUFFIX = ".zs";

/** A game file of a given size: as stored, or (`content`) its decompressed content. */
export interface GameFileOfSize {
  readonly path: string;
  readonly content: boolean;
}

/** Checks the content of "index.json" (outside data) and turns it into typed entries. */
export function parseRomfsIndex(json: unknown): RomfsEntry[] {
  if (typeof json !== "object" || json === null || !("files" in json) || !Array.isArray(json.files)) {
    throw new Error("romfs/index.json must be an object with a \"files\" list.");
  }
  const files: unknown[] = json.files;
  return files.map((item, position) => {
    if (typeof item !== "object" || item === null || !("path" in item) || !("offset" in item) || !("size" in item)) {
      throw new Error(`Entry ${position} of romfs/index.json needs "path", "offset" and "size".`);
    }
    const { path, offset, size } = item;
    if (
      typeof path !== "string" ||
      typeof offset !== "number" ||
      typeof size !== "number" ||
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(size)
    ) {
      throw new Error(`Entry ${position} of romfs/index.json has a wrong "path", "offset" or "size".`);
    }
    return { path, offset, size };
  });
}

/**
 * Checks the content of an add-on content's "aoc-index.bin" (outside data) and turns it into typed entries. Little-endian:
 * "TOTKRFS1", the number of files (u64), where the names start (u64: right after the table), then for each file its
 * offset in the folder's "romfs.bin" (u64), its size (u64), where its name starts among the names (u32) and the name's
 * length (u32, the zeros that may end it included); the names follow, in UTF-8.
 */
export function parseAddOnIndex(bytes: Uint8Array, where = ADD_ON_INDEX_FILE): RomfsEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < ADD_ON_HEADER_BYTES || new TextDecoder().decode(bytes.subarray(0, ADD_ON_INDEX_MAGIC.length)) !== ADD_ON_INDEX_MAGIC) {
    throw new Error(`${where} is not an add-on content index: it does not start with "${ADD_ON_INDEX_MAGIC}".`);
  }
  const count = Number(view.getBigUint64(8, true));
  const names = Number(view.getBigUint64(16, true));
  if (!Number.isSafeInteger(count) || names !== ADD_ON_HEADER_BYTES + count * ADD_ON_ENTRY_BYTES || names > bytes.length) {
    throw new Error(`${where} lists ${count} files, but its names do not start right after their table.`);
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const entries: RomfsEntry[] = [];
  for (let index = 0; index < count; index++) {
    const at = ADD_ON_HEADER_BYTES + index * ADD_ON_ENTRY_BYTES;
    const offset = Number(view.getBigUint64(at, true));
    const size = Number(view.getBigUint64(at + 8, true));
    const nameStart = names + view.getUint32(at + 16, true);
    const nameEnd = nameStart + view.getUint32(at + 20, true);
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || nameEnd > bytes.length) {
      throw new Error(`File ${index} of ${where} has a wrong offset, size or name.`);
    }
    let path: string;
    try {
      path = decoder.decode(bytes.subarray(nameStart, nameEnd)).replace(/\0+$/, "");
    } catch {
      throw new Error(`File ${index} of ${where} has a name that is not UTF-8.`);
    }
    if (path === "") {
      throw new Error(`File ${index} of ${where} has no name.`);
    }
    entries.push({ path, offset, size });
  }
  return entries;
}

export class RomfsReader {
  private readonly entries: ReadonlyMap<string, StoredEntry>;
  private sizes: ReadonlyMap<number, readonly GameFileOfSize[]> | null = null;

  constructor(installation: GameInstallation) {
    const index = parseRomfsIndex(JSON.parse(readFileSync(join(installation.romfsFolder, "index.json"), "utf-8")));
    const romfsData = join(installation.romfsFolder, "romfs.bin");
    const entries = new Map<string, StoredEntry>(index.map((entry) => [entry.path, { ...entry, dataPath: romfsData }]));
    for (const folder of installation.addOnFolders) {
      const indexPath = join(folder, ADD_ON_INDEX_FILE);
      const dataPath = join(folder, ADD_ON_DATA_FILE);
      const dataSize = statSync(dataPath).size;
      for (const entry of parseAddOnIndex(readFileSync(indexPath), `"${indexPath}"`)) {
        if (entry.offset + entry.size > dataSize) {
          throw new Error(`"${entry.path}" of "${indexPath}" goes past the end of "${dataPath}".`);
        }
        if (!entries.has(entry.path)) {
          entries.set(entry.path, { ...entry, dataPath });
        }
      }
    }
    this.entries = entries;
  }

  /** All file paths, sorted. */
  listPaths(): string[] {
    return [...this.entries.keys()].sort();
  }

  has(path: string): boolean {
    return this.entries.has(path);
  }

  /** The file as it is stored (still compressed for ".zs" files). */
  readStoredFile(path: string): Uint8Array {
    const entry = this.entries.get(path);
    if (entry === undefined) {
      throw new Error(`The game has no file "${path}".`);
    }
    const bytes = new Uint8Array(entry.size);
    const handle = openSync(entry.dataPath, "r");
    try {
      const read = readSync(handle, bytes, 0, entry.size, entry.offset);
      if (read !== entry.size) {
        throw new Error(`Could read only ${read} of ${entry.size} bytes of "${path}".`);
      }
    } finally {
      closeSync(handle);
    }
    return bytes;
  }

  /**
   * Every game file by the size of its bytes: as stored (`content` false), and for a ".zs" file also its content's size
   * when its frame header says it (`content` true). Made once (it reads the first bytes of each compressed file).
   */
  sizeIndex(): ReadonlyMap<number, readonly GameFileOfSize[]> {
    if (this.sizes !== null) {
      return this.sizes;
    }
    const sizes = new Map<number, GameFileOfSize[]>();
    const add = (size: number, file: GameFileOfSize): void => {
      const list = sizes.get(size);
      if (list === undefined) {
        sizes.set(size, [file]);
      } else {
        list.push(file);
      }
    };
    const head = new Uint8Array(ZSTD_HEADER_BYTES);
    const handles = new Map<string, number>();
    const handleOf = (dataPath: string): number => {
      let handle = handles.get(dataPath);
      if (handle === undefined) {
        handle = openSync(dataPath, "r");
        handles.set(dataPath, handle);
      }
      return handle;
    };
    try {
      for (const entry of this.entries.values()) {
        add(entry.size, { path: entry.path, content: false });
        if (entry.path.endsWith(COMPRESSED_SUFFIX)) {
          const read = readSync(handleOf(entry.dataPath), head, 0, Math.min(ZSTD_HEADER_BYTES, entry.size), entry.offset);
          const content = zstdFrameContentSize(head.subarray(0, read));
          if (content !== null) {
            add(content, { path: entry.path, content: true });
          }
        }
      }
    } finally {
      for (const handle of handles.values()) {
        closeSync(handle);
      }
    }
    this.sizes = sizes;
    return sizes;
  }

  /** The file content, decompressed when its name ends with ".zs". */
  readFile(path: string): Uint8Array {
    const stored = this.readStoredFile(path);
    return path.endsWith(COMPRESSED_SUFFIX) ? decompressZstd(stored) : stored;
  }
}
