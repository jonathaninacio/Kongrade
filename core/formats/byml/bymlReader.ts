/**
 * Reads a BYML document into values, without losing anything.
 *
 * The file has a header, then a table with the names of the fields, a table with the texts, and the values. A list or
 * an object has one slot of 4 bytes for each of its values. The slot has the value itself, or the number of a text in
 * its table, or the place of the value in the file.
 *
 * ⚠️ Several slots can have the same place, and a broken file can even have a list that is inside itself. So a very
 * small file can give a huge document. A file that comes from a stranger must be read with a limit (`BymlReadLimits`).
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { type BymlArray, type BymlDocument, type BymlHash, BymlTypeCode, type BymlValue, eightByteScalarCodes, fourByteScalarCodes } from "./bymlTypes.ts";

const HEADER_SIZE = 16;
const SLOT_SIZE = 4;
/** The size of a field: its name and its type, then its slot. */
const FIELD_SIZE = 8;

export interface BymlReadLimits {
  /** The most lists and objects that the document can have. */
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
  const names = readTextTable(reader, reader.readUint32(4));
  const texts = readTextTable(reader, reader.readUint32(8));
  const root = reader.readUint32(12);
  const values = new BymlValues(reader, names, texts, limits?.maxContainers ?? Infinity);
  return { version: reader.readUint16(2), endianness, root: root === 0 ? null : values.readContainer(root) };
}

/** The type of a container or of a table, and how many values it has. */
function readHead(reader: ByteReader, place: number): { readonly typeCode: number; readonly count: number } {
  const word = reader.readUint32(place);
  return reader.endianness === "little" ? { typeCode: word & 0xff, count: word >>> 8 } : { typeCode: word >>> 24, count: word & 0xffffff };
}

/** A document without any text has no table: its place is then 0. */
function readTextTable(reader: ByteReader, place: number): readonly string[] {
  if (place === 0) {
    return [];
  }
  const { typeCode, count } = readHead(reader, place);
  if (typeCode !== BymlTypeCode.stringTable) {
    throw new Error(`Expected a string table at offset ${place}, found type 0x${typeCode.toString(16)}.`);
  }
  const texts: string[] = [];
  for (let index = 0; index < count; index++) {
    texts.push(reader.readZeroTerminatedString(place + reader.readUint32(place + SLOT_SIZE * (index + 1))));
  }
  return texts;
}

class BymlValues {
  readonly #reader: ByteReader;
  readonly #names: readonly string[];
  readonly #texts: readonly string[];
  readonly #maxContainers: number;
  #containerCount = 0;

  constructor(reader: ByteReader, names: readonly string[], texts: readonly string[], maxContainers: number) {
    this.#reader = reader;
    this.#names = names;
    this.#texts = texts;
    this.#maxContainers = maxContainers;
  }

  readContainer(place: number): BymlArray | BymlHash {
    this.#containerCount++;
    if (this.#containerCount > this.#maxContainers) {
      throw new Error(`This BYML document holds more than ${this.#maxContainers} lists and objects: it is refused.`);
    }
    const { typeCode, count } = readHead(this.#reader, place);
    if (typeCode === BymlTypeCode.array) {
      return this.#readList(place + SLOT_SIZE, count);
    }
    if (typeCode === BymlTypeCode.hash) {
      return this.#readObject(place + SLOT_SIZE, count);
    }
    throw new Error(`Expected an array or a hash at offset ${place}, found type 0x${typeCode.toString(16)}.`);
  }

  /** A list has the types of all its values first, one byte each, then their slots. */
  #readList(start: number, count: number): BymlArray {
    const typeCodes = this.#reader.readBytes(start, count);
    const slots = start + Math.ceil(count / SLOT_SIZE) * SLOT_SIZE;
    const items: BymlValue[] = [];
    for (let index = 0; index < count; index++) {
      items.push(this.#readValue(typeCodes[index] ?? 0, slots + SLOT_SIZE * index));
    }
    return { kind: "array", items };
  }

  #readObject(start: number, count: number): BymlHash {
    const isLittle = this.#reader.endianness === "little";
    const entries = new Map<string, BymlValue>();
    for (let index = 0; index < count; index++) {
      const field = start + FIELD_SIZE * index;
      const word = this.#reader.readUint32(field);
      const nameNumber = isLittle ? word & 0xffffff : word >>> 8;
      const typeCode = isLittle ? word >>> 24 : word & 0xff;
      const name = this.#names[nameNumber];
      if (name === undefined) {
        throw new Error(`The field at offset ${field} uses the name number ${nameNumber}, which does not exist.`);
      }
      entries.set(name, this.#readValue(typeCode, field + SLOT_SIZE));
    }
    return { kind: "hash", entries };
  }

  #readValue(typeCode: number, slot: number): BymlValue {
    if (fourByteScalarCodes.has(typeCode)) {
      return { kind: "scalar", typeCode, bytes: this.#readNumberBytes(slot, 4) };
    }
    const content = this.#reader.readUint32(slot);
    if (eightByteScalarCodes.has(typeCode)) {
      return { kind: "scalar", typeCode, bytes: this.#readNumberBytes(content, 8) };
    }
    switch (typeCode) {
      case BymlTypeCode.string:
        return this.#textAt(content, slot);
      case BymlTypeCode.binary:
        return { kind: "binary", data: this.#reader.readBytes(content + SLOT_SIZE, this.#reader.readUint32(content)).slice() };
      case BymlTypeCode.array:
      case BymlTypeCode.hash:
        return this.readContainer(content);
      default:
        throw new Error(`Unknown BYML type 0x${typeCode.toString(16)} at offset ${slot}.`);
    }
  }

  #textAt(number: number, slot: number): string {
    const text = this.#texts[number];
    if (text === undefined) {
      throw new Error(`The value at offset ${slot} uses the text number ${number}, which does not exist.`);
    }
    return text;
  }

  /** Copies the bytes of a number, in little-endian order. */
  #readNumberBytes(place: number, count: number): Uint8Array {
    const bytes = this.#reader.readBytes(place, count).slice();
    return this.#reader.endianness === "little" ? bytes : bytes.reverse();
  }
}
