/**
 * Reads the table of the keys and the table of the texts from the bytes of a BYML document.
 * The game needs some rules there, and the tests check them. For example, the two tables are sorted, because the game
 * searches them by halves.
 */

import { ByteReader } from "../../core/binary/ByteReader.ts";
import { compareUtf8 } from "../../core/formats/byml/utf8Order.ts";

function readTable(reader: ByteReader, tableOffset: number): string[] {
  if (tableOffset === 0) {
    return [];
  }
  const word = reader.readUint32(tableOffset);
  const count = reader.endianness === "little" ? word >>> 8 : word & 0xffffff;
  const strings: string[] = [];
  for (let index = 0; index < count; index++) {
    strings.push(reader.readZeroTerminatedString(tableOffset + reader.readUint32(tableOffset + 4 + 4 * index)));
  }
  return strings;
}

export function readBymlTables(bytes: Uint8Array): { keys: string[]; strings: string[] } {
  const reader = new ByteReader(bytes, bytes[0] === 0x59 ? "little" : "big"); // 0x59 = "Y" of "YB"
  return { keys: readTable(reader, reader.readUint32(4)), strings: readTable(reader, reader.readUint32(8)) };
}

/** True when each text is strictly after the one before it, in the order of the bytes of UTF-8. */
export function isStrictlySorted(strings: readonly string[]): boolean {
  return strings.every((text, index) => index === 0 || compareUtf8(strings[index - 1] ?? "", text) < 0);
}
