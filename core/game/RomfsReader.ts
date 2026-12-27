/**
 * Reads the files of the game, from the folder where the recomp is installed. The files are never copied into the
 * project.
 *
 * The game has a main content, and the user can also have its add-on content. Both are read as one set of files. No
 * file of the game is in both. If there were one, the main content would be used.
 *
 * A file whose name ends with ".zs" is compressed.
 */

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseJson } from "../formats/json.ts";
import { decompressZstd } from "../formats/zstd.ts";
import { ZSTD_HEADER_BYTES, zstdFrameContentSize } from "../formats/zstdFrameSize.ts";
import { parseAddOnIndex, parseRomfsIndex, type RomfsEntry } from "./fileIndexes.ts";
import { ADD_ON_DATA_FILE, ADD_ON_INDEX_FILE, type GameInstallation } from "./gameInstallation.ts";
import { PackedFile } from "./PackedFile.ts";

const COMPRESSED_ENDING = ".zs";

/** A file of the game, and the large file that has it. */
interface StoredFile extends RomfsEntry {
  readonly packed: PackedFile;
}

/** A file of the game that has a given size. `content` is true when this is its size once it is decompressed. */
export interface GameFileOfSize {
  readonly path: string;
  readonly content: boolean;
}

/** The files of the game, by their size in bytes. */
export type GameFilesBySize = ReadonlyMap<number, readonly GameFileOfSize[]>;

export class RomfsReader {
  readonly #files: ReadonlyMap<string, StoredFile>;
  #bySize: GameFilesBySize | null = null;

  constructor({ romfsFolder, addOnFolders }: GameInstallation) {
    const packed = new PackedFile(join(romfsFolder, "romfs.bin"));
    const index = parseRomfsIndex(parseJson(readFileSync(join(romfsFolder, "index.json"), "utf-8")));
    const files = new Map<string, StoredFile>(index.map((entry) => [entry.path, { ...entry, packed }]));
    for (const file of addOnFolders.flatMap(readAddOnFiles)) {
      if (!files.has(file.path)) {
        files.set(file.path, file);
      }
    }
    this.#files = files;
  }

  /** The paths of all the files, in alphabetical order. */
  listPaths(): string[] {
    return [...this.#files.keys()].sort();
  }

  has(path: string): boolean {
    return this.#files.has(path);
  }

  /** Reads a file as it is in the game. It can be compressed. */
  readStoredFile(path: string): Uint8Array {
    const file = this.#files.get(path);
    if (file === undefined) {
      throw new Error(`The game has no file "${path}".`);
    }
    return file.packed.read(file.offset, file.size);
  }

  /** Reads a file, and decompresses it. */
  readFile(path: string): Uint8Array {
    const stored = this.readStoredFile(path);
    return path.endsWith(COMPRESSED_ENDING) ? decompressZstd(stored) : stored;
  }

  /**
   * The files by their size. A compressed file is there twice: with its size in the game, and with its size once it is
   * decompressed.
   */
  sizeIndex(): GameFilesBySize {
    this.#bySize ??= groupBySize([...this.#files.values()]);
    return this.#bySize;
  }
}

function readAddOnFiles(folder: string): StoredFile[] {
  const indexPath = join(folder, ADD_ON_INDEX_FILE);
  const dataPath = join(folder, ADD_ON_DATA_FILE);
  const dataSize = statSync(dataPath).size;
  const packed = new PackedFile(dataPath);
  return parseAddOnIndex(readFileSync(indexPath), `"${indexPath}"`).map((entry) => {
    if (entry.offset + entry.size > dataSize) {
      throw new Error(`"${entry.path}" of "${indexPath}" goes past the end of "${dataPath}".`);
    }
    return { ...entry, packed };
  });
}

/** Only reads the start of each compressed file, where its real size is. */
function groupBySize(files: readonly StoredFile[]): GameFilesBySize {
  const sizes = new Map<number, GameFileOfSize[]>();
  const add = (size: number, file: GameFileOfSize): void => {
    const others = sizes.get(size);
    if (others === undefined) {
      sizes.set(size, [file]);
    } else {
      others.push(file);
    }
  };
  for (const [packed, stored] of Map.groupBy(files, (file) => file.packed)) {
    packed.readParts((readPart) => {
      for (const { path, offset, size } of stored) {
        add(size, { path, content: false });
        const contentSize = path.endsWith(COMPRESSED_ENDING) ? zstdFrameContentSize(readPart(offset, Math.min(ZSTD_HEADER_BYTES, size))) : null;
        if (contentSize !== null) {
          add(contentSize, { path, content: true });
        }
      }
    });
  }
  return sizes;
}
