/**
 * Reads a BYML document (version 7, little-endian "YB" or big-endian "BY") into typed values, without losing anything.
 *
 * Layout of the file:
 *   - header (16 bytes): signature, version, offset of the key table, offset of the string table, offset of the root;
 *   - key table and string table: sorted lists of zero-terminated UTF-8 strings;
 *   - nodes: each node starts with a 4-byte header (type code and number of items).
 *       * an array stores the type code of each item, then one 4-byte slot per item;
 *       * a hash stores one 8-byte entry per item: key index (3 bytes) and type code, then the 4-byte slot.
 *     A slot holds the value itself (4-byte numbers), an index (strings) or an offset (containers, 8-byte numbers,
 *     binary data).
 * Big documents share identical nodes: two slots may point to the same offset. The reader gives each slot its own
 * value, so the result is a plain tree.
 *
 * Untrusted documents (a file in a package from a stranger) are read with a limit on the number of containers: a few
 * bytes whose slots point many times to the same node, or to a node that holds itself, would otherwise grow into a
 * huge tree or never end.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import {
  BymlTypeCode,
  eightByteScalarCodes,
  fourByteScalarCodes,
  type BymlArray,
  type BymlDocument,
  type BymlHash,
  type BymlValue,
} from "./bymlTypes.ts";

const HEADER_SIZE = 16;

export interface BymlReadLimits {
  /** The most arrays and hashes the reader builds before it refuses the document. */
  readonly maxContainers: number;
}

export function readByml(data: Uint8Array, limits: BymlReadLimits | null = null): BymlDocument {
  const signature = String.fromCharCode(data[0] ?? 0, data[1] ?? 0);
  if (signature !== "YB" && signature !== "BY") {
    throw new Error(`This is not a BYML document: it starts with "${signature}" instead of "YB" or "BY".`);
  }
  if (data.length < HEADER_SIZE) {
    throw new Error("This BYML document is shorter than its header.");
  }
  const endianness = signature === "YB" ? "little" : "big";
  const reader = new ByteReader(data, endianness);
  const parser = new BymlParser(reader, limits?.maxContainers ?? Number.POSITIVE_INFINITY);
  const version = reader.readUint16(2);
  const keyTableOffset = reader.readUint32(4);
  const stringTableOffset = reader.readUint32(8);
  const rootOffset = reader.readUint32(12);
  parser.keys = keyTableOffset === 0 ? [] : parser.readStringTable(keyTableOffset);
  parser.strings = stringTableOffset === 0 ? [] : parser.readStringTable(stringTableOffset);
  const root = rootOffset === 0 ? null : parser.readContainer(rootOffset);
  return { version, endianness, root };
}

class BymlParser {
  keys: readonly string[] = [];
  strings: readonly string[] = [];
  private readonly reader: ByteReader;
  private readonly maxContainers: number;
  private containerCount = 0;

  constructor(reader: ByteReader, maxContainers: number) {
    this.reader = reader;
    this.maxContainers = maxContainers;
  }

  /** A node header: the type code and the item count, in the order of the file's endianness. */
  readNodeHeader(offset: number): { typeCode: number; count: number } {
    const word = this.reader.readUint32(offset);
    return this.reader.endianness === "little"
      ? { typeCode: word & 0xff, count: word >>> 8 }
      : { typeCode: word >>> 24, count: word & 0xffffff };
  }

  readStringTable(offset: number): string[] {
    const { typeCode, count } = this.readNodeHeader(offset);
    if (typeCode !== BymlTypeCode.stringTable) {
      throw new Error(`Expected a string table at offset ${offset}, found type 0x${typeCode.toString(16)}.`);
    }
    const strings: string[] = [];
    for (let index = 0; index < count; index++) {
      const relative = this.reader.readUint32(offset + 4 + 4 * index);
      strings.push(this.reader.readZeroTerminatedString(offset + relative));
    }
    return strings;
  }

  readContainer(offset: number): BymlArray | BymlHash {
    this.containerCount++;
    if (this.containerCount > this.maxContainers) {
      throw new Error(`This BYML document holds more than ${this.maxContainers} lists and objects: it is refused.`);
    }
    const { typeCode, count } = this.readNodeHeader(offset);
    if (typeCode === BymlTypeCode.array) {
      return this.readArray(offset, count);
    }
    if (typeCode === BymlTypeCode.hash) {
      return this.readHash(offset, count);
    }
    throw new Error(`Expected an array or a hash at offset ${offset}, found type 0x${typeCode.toString(16)}.`);
  }

  private readArray(offset: number, count: number): BymlArray {
    const typeCodes = this.reader.readBytes(offset + 4, count);
    // The slots start after the type codes, aligned to 4 bytes.
    const firstSlot = offset + 4 + Math.ceil(count / 4) * 4;
    const items: BymlValue[] = [];
    for (let index = 0; index < count; index++) {
      items.push(this.readValue(typeCodes[index] ?? 0, firstSlot + 4 * index));
    }
    return { kind: "array", items };
  }

  private readHash(offset: number, count: number): BymlHash {
    const entries = new Map<string, BymlValue>();
    for (let index = 0; index < count; index++) {
      const entryOffset = offset + 4 + 8 * index;
      const word = this.reader.readUint32(entryOffset);
      const keyIndex = this.reader.endianness === "little" ? word & 0xffffff : word >>> 8;
      const typeCode = this.reader.endianness === "little" ? word >>> 24 : word & 0xff;
      const key = this.keys[keyIndex];
      if (key === undefined) {
        throw new Error(`A hash at offset ${offset} uses key number ${keyIndex}, which does not exist.`);
      }
      entries.set(key, this.readValue(typeCode, entryOffset + 4));
    }
    return { kind: "hash", entries };
  }

  private readValue(typeCode: number, slot: number): BymlValue {
    if (typeCode === BymlTypeCode.string) {
      const index = this.reader.readUint32(slot);
      const text = this.strings[index];
      if (text === undefined) {
        throw new Error(`A value at offset ${slot} uses string number ${index}, which does not exist.`);
      }
      return text;
    }
    if (fourByteScalarCodes.has(typeCode)) {
      return { kind: "scalar", typeCode, bytes: this.readLittleEndianBytes(slot, 4) };
    }
    if (eightByteScalarCodes.has(typeCode)) {
      return { kind: "scalar", typeCode, bytes: this.readLittleEndianBytes(this.reader.readUint32(slot), 8) };
    }
    if (typeCode === BymlTypeCode.binary) {
      const dataOffset = this.reader.readUint32(slot);
      const size = this.reader.readUint32(dataOffset);
      return { kind: "binary", data: this.reader.readBytes(dataOffset + 4, size).slice() };
    }
    if (typeCode === BymlTypeCode.array || typeCode === BymlTypeCode.hash) {
      return this.readContainer(this.reader.readUint32(slot));
    }
    throw new Error(`Unknown BYML type 0x${typeCode.toString(16)} at offset ${slot}.`);
  }

  /** Copies `count` bytes and puts them in little-endian order, whatever the file's order. */
  private readLittleEndianBytes(offset: number, count: number): Uint8Array {
    const copy = this.reader.readBytes(offset, count).slice();
    return this.reader.endianness === "little" ? copy : copy.reverse();
  }
}
