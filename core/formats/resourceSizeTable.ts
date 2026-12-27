/**
 * The table that says how much memory each file of the game takes:
 * "System/Resource/ResourceSizeTable.Product.rsizetable.zs". Here, the memory of a file is called its room.
 *
 * ⚠️ The game keeps the room of a file free before it loads the file. It stops when the file needs more, or when a new
 * file is not in the table.
 *
 * The table does not have the paths of the files. It has a number computed from each path. When two paths give the same
 * number, the table has a second list, with the whole paths. In both cases, a path is without its ending ".zs".
 */

import { crc32 } from "node:zlib";
import { ByteReader } from "../binary/ByteReader.ts";
import { ByteWriter } from "../binary/ByteWriter.ts";

const SIGNATURE = "RESTBL";
/** The places of the fields of the header. */
const HEADER = { version: 6, nameLength: 10, numberCount: 14, nameCount: 18, size: 22 } as const;
const WORD = 4;
const COMPRESSED_ENDING = ".zs";

export interface ResourceSizeTable {
  readonly version: number;
  /** How many bytes a path takes in the second list. */
  readonly nameLength: number;
  /** The first list: the room of each file, by the number of its path. */
  readonly roomByHash: Map<number, number>;
  /** The second list: the room of each file, by its path. */
  readonly roomByName: Map<string, number>;
}

/** The path of a file as the table has it. */
export function resourceKey(gamePath: string): string {
  return gamePath.endsWith(COMPRESSED_ENDING) ? gamePath.slice(0, -COMPRESSED_ENDING.length) : gamePath;
}

export function readResourceSizeTable(bytes: Uint8Array): ResourceSizeTable {
  const reader = new ByteReader(bytes);
  if (bytes.length < HEADER.size || reader.readAscii(0, SIGNATURE.length) !== SIGNATURE) {
    throw new Error('This is not a resource size table: it does not start with "RESTBL".');
  }
  const nameLength = reader.readUint32(HEADER.nameLength);
  const numberCount = reader.readUint32(HEADER.numberCount);
  const nameCount = reader.readUint32(HEADER.nameCount);
  const names = HEADER.size + 2 * WORD * numberCount;
  const size = names + (nameLength + WORD) * nameCount;
  if (bytes.length !== size) {
    throw new Error(`The resource size table has ${bytes.length} bytes; its header announces ${size}.`);
  }
  const roomByHash = new Map<number, number>();
  for (let place = HEADER.size; place < names; place += 2 * WORD) {
    roomByHash.set(reader.readUint32(place), reader.readUint32(place + WORD));
  }
  const roomByName = new Map<string, number>();
  for (let place = names; place < size; place += nameLength + WORD) {
    // The end of a path is filled with zeros.
    const name = reader.readText(place, nameLength).split("\0")[0] ?? "";
    roomByName.set(name, reader.readUint32(place + nameLength));
  }
  return { version: reader.readUint32(HEADER.version), nameLength, roomByHash, roomByName };
}

/** The game searches both lists, so they must be in order. */
export function writeResourceSizeTable({ version, nameLength, roomByHash, roomByName }: ResourceSizeTable): Uint8Array {
  const writer = new ByteWriter();
  writer.writeBytes(new TextEncoder().encode(SIGNATURE));
  [version, nameLength, roomByHash.size, roomByName.size].forEach((number) => writer.writeUint32(number));
  for (const [number, room] of [...roomByHash].sort(([first], [second]) => first - second)) {
    writer.writeUint32(number);
    writer.writeUint32(room);
  }
  for (const name of [...roomByName.keys()].sort()) {
    const bytes = new TextEncoder().encode(name);
    if (bytes.length >= nameLength) {
      throw new Error(`The path "${name}" is too long for a name entry of the resource size table.`);
    }
    writer.writeBytes(bytes);
    writer.writeZeros(nameLength - bytes.length);
    writer.writeUint32(roomByName.get(name) ?? 0);
  }
  return writer.toBytes();
}

/** The room of a file. It is undefined when the table does not have this file. */
export function roomOf(table: ResourceSizeTable, key: string): number | undefined {
  return table.roomByName.get(key) ?? table.roomByHash.get(crc32(key));
}

/** Whether a new file would take the place of another file in the table. */
export function collidesWithExistingEntry(table: ResourceSizeTable, key: string): boolean {
  return table.roomByName.has(key) || table.roomByHash.has(crc32(key));
}

export function setRoom(table: ResourceSizeTable, key: string, room: number): void {
  if (table.roomByName.has(key)) {
    table.roomByName.set(key, room);
  } else {
    table.roomByHash.set(crc32(key), room);
  }
}
