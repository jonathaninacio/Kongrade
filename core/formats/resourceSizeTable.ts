/**
 * The resource size table ("System/Resource/ResourceSizeTable.Product.rsizetable.zs", format "RESTBL" version 1).
 *
 * For each game file, the game reserves memory before it loads the file. The table says how much. If a mod makes a file
 * bigger than its room, or adds a file without an entry, the game crashes (when it starts, or when it loads a map).
 *
 * Layout (little-endian): "RESTBL", version (u32), name length (u32), number of hash entries (u32), number of name
 * entries (u32); then the hash entries: (CRC-32 of the path, room), sorted by CRC; then the name entries: (path padded
 * with zeros to the name length, room), sorted by path. Paths are game paths without the ".zs" suffix. A path has a
 * name entry when its CRC-32 collides with another path; otherwise a hash entry.
 */

import { crc32 } from "node:zlib";

const SIGNATURE = "RESTBL";
const HEADER_SIZE = 22;
const HASH_ENTRY_SIZE = 8;
const COMPRESSED_SUFFIX = ".zs";

export interface ResourceSizeTable {
  readonly version: number;
  readonly nameLength: number;
  /** Room by CRC-32 of the path. */
  readonly roomByHash: Map<number, number>;
  /** Room by path, for the paths whose CRC-32 collides. */
  readonly roomByName: Map<string, number>;
}

const textDecoder = new TextDecoder("utf-8", { fatal: true });
const textEncoder = new TextEncoder();

/** The key of a game path in the table: the path without ".zs". */
export function resourceKey(gamePath: string): string {
  return gamePath.endsWith(COMPRESSED_SUFFIX) ? gamePath.slice(0, -COMPRESSED_SUFFIX.length) : gamePath;
}

export function readResourceSizeTable(bytes: Uint8Array): ResourceSizeTable {
  if (String.fromCharCode(...bytes.subarray(0, SIGNATURE.length)) !== SIGNATURE) {
    throw new Error("This is not a resource size table: it does not start with \"RESTBL\".");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(6, true);
  const nameLength = view.getUint32(10, true);
  const hashCount = view.getUint32(14, true);
  const nameCount = view.getUint32(18, true);
  const expectedSize = HEADER_SIZE + HASH_ENTRY_SIZE * hashCount + (nameLength + 4) * nameCount;
  if (bytes.length !== expectedSize) {
    throw new Error(`The resource size table has ${bytes.length} bytes; its header announces ${expectedSize}.`);
  }
  const roomByHash = new Map<number, number>();
  let offset = HEADER_SIZE;
  for (let index = 0; index < hashCount; index++) {
    roomByHash.set(view.getUint32(offset, true), view.getUint32(offset + 4, true));
    offset += HASH_ENTRY_SIZE;
  }
  const roomByName = new Map<string, number>();
  for (let index = 0; index < nameCount; index++) {
    const raw = bytes.subarray(offset, offset + nameLength);
    const end = raw.indexOf(0);
    roomByName.set(textDecoder.decode(end < 0 ? raw : raw.subarray(0, end)), view.getUint32(offset + nameLength, true));
    offset += nameLength + 4;
  }
  return { version, nameLength, roomByHash, roomByName };
}

export function writeResourceSizeTable(table: ResourceSizeTable): Uint8Array {
  const hashes = [...table.roomByHash.keys()].sort((first, second) => first - second);
  const names = [...table.roomByName.keys()].sort();
  const bytes = new Uint8Array(HEADER_SIZE + HASH_ENTRY_SIZE * hashes.length + (table.nameLength + 4) * names.length);
  const view = new DataView(bytes.buffer);
  bytes.set(textEncoder.encode(SIGNATURE), 0);
  view.setUint32(6, table.version, true);
  view.setUint32(10, table.nameLength, true);
  view.setUint32(14, hashes.length, true);
  view.setUint32(18, names.length, true);
  let offset = HEADER_SIZE;
  for (const hash of hashes) {
    view.setUint32(offset, hash, true);
    view.setUint32(offset + 4, table.roomByHash.get(hash) ?? 0, true);
    offset += HASH_ENTRY_SIZE;
  }
  for (const name of names) {
    const encoded = textEncoder.encode(name);
    if (encoded.length >= table.nameLength) {
      throw new Error(`The path "${name}" is too long for a name entry of the resource size table.`);
    }
    bytes.set(encoded, offset);
    view.setUint32(offset + table.nameLength, table.roomByName.get(name) ?? 0, true);
    offset += table.nameLength + 4;
  }
  return bytes;
}

/** The room of a path (without ".zs"), or undefined when the table has no entry for it. */
export function roomOf(table: ResourceSizeTable, key: string): number | undefined {
  return table.roomByName.get(key) ?? table.roomByHash.get(crc32(key));
}

/** True when a new path would take the place of another path's entry (same CRC-32). */
export function collidesWithExistingEntry(table: ResourceSizeTable, key: string): boolean {
  return table.roomByName.has(key) || table.roomByHash.has(crc32(key));
}

/** Sets the room of a path: in its name entry if it has one, else in the hash entries. */
export function setRoom(table: ResourceSizeTable, key: string, room: number): void {
  if (table.roomByName.has(key)) {
    table.roomByName.set(key, room);
  } else {
    table.roomByHash.set(crc32(key), room);
  }
}
