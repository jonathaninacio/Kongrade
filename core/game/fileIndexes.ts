/**
 * Reads the lists of the files of the game. The recomp keeps all these files one after the other in a large file,
 * "romfs.bin". A list says where each file starts in it, and its size.
 *
 * There are two kinds of lists: "index.json" for the game, and "aoc-index.bin" for its add-on content, such as DK
 * Island. They come from outside, so each value is checked.
 */

import { ByteReader } from "../binary/ByteReader.ts";
import { isJsonList, isJsonObject, type JsonValue } from "../formats/json.ts";
import { ADD_ON_INDEX_FILE } from "./gameInstallation.ts";

/** The place of a file of the game. */
export interface RomfsEntry {
  /** Its name in the game, such as "StageData/RaceLevelStage.alsarc.zs". */
  readonly path: string;
  readonly offset: number;
  readonly size: number;
}

export function parseRomfsIndex(json: JsonValue | undefined): RomfsEntry[] {
  const files = isJsonObject(json) ? json["files"] : undefined;
  if (!isJsonList(files)) {
    throw new Error('romfs/index.json must be an object with a "files" list.');
  }
  return files.map((item, position) => {
    const { path, offset, size } = isJsonObject(item) ? item : {};
    if (typeof path !== "string" || !isWholeNumber(offset) || !isWholeNumber(size)) {
      throw new Error(`Entry ${position} of romfs/index.json has a wrong "path", "offset" or "size".`);
    }
    return { path, offset, size };
  });
}

function isWholeNumber(value: JsonValue | undefined): value is number {
  return Number.isSafeInteger(value);
}

const ADD_ON_SIGNATURE = "TOTKRFS1";
/**
 * The places of the fields of the list of an add-on content. Its files come right after the header, then their names.
 */
const ADD_ON_HEADER = { fileCount: 0x08, names: 0x10, size: 0x18 } as const;
const ADD_ON_FILE = { offset: 0x00, size: 0x08, name: 0x10, nameLength: 0x14, entrySize: 0x18 } as const;

/** `where` names the list in the errors. */
export function parseAddOnIndex(bytes: Uint8Array, where = ADD_ON_INDEX_FILE): RomfsEntry[] {
  const reader = new ByteReader(bytes);
  if (bytes.length < ADD_ON_HEADER.size || reader.readAscii(0, ADD_ON_SIGNATURE.length) !== ADD_ON_SIGNATURE) {
    throw new Error(`${where} is not an add-on content index: it does not start with "${ADD_ON_SIGNATURE}".`);
  }
  const fileCount = reader.readUint64(ADD_ON_HEADER.fileCount);
  const names = reader.readUint64(ADD_ON_HEADER.names);
  if (names !== ADD_ON_HEADER.size + fileCount * ADD_ON_FILE.entrySize || names > bytes.length) {
    throw new Error(`${where} lists ${fileCount} files, but its names do not start right after their table.`);
  }
  return Array.from({ length: fileCount }, (_, index) => {
    const file = ADD_ON_HEADER.size + index * ADD_ON_FILE.entrySize;
    const name = reader.readText(names + reader.readUint32(file + ADD_ON_FILE.name), reader.readUint32(file + ADD_ON_FILE.nameLength));
    const path = name.replace(/\0+$/, "");
    if (path === "") {
      throw new Error(`File ${index} of ${where} has no name.`);
    }
    return { path, offset: reader.readUint64(file + ADD_ON_FILE.offset), size: reader.readUint64(file + ADD_ON_FILE.size) };
  });
}
