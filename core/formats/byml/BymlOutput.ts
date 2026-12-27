/**
 * Writes the values of a BYML document, one after the other. See `bymlWriter.ts` for the whole file.
 *
 * A container has one slot of 4 bytes for each of its values. The slot has the value itself, or the number of a text,
 * or the place of the value in the file. So a container writes its slots first, then its values, and fills each slot on
 * the way.
 */

import type { ByteWriter } from "../../binary/ByteWriter.ts";
import { type BymlArray, type BymlHash, type BymlScalar, BymlTypeCode, type BymlValue, fourByteScalarCodes } from "./bymlTypes.ts";
import { type BymlContainer, bytesToHex, type ContainerNumbers, sortedFields } from "./sameContainers.ts";

const SLOT_SIZE = 4;
/** The size of a field: its name and its type, then its slot. */
const FIELD_SIZE = 8;
const LONG_NUMBER_SIZE = 8;

const textEncoder = new TextEncoder();

/** The place of each text in the table that has it. */
export type TextPlaces = ReadonlyMap<string, number>;

/** Writes the head of a container or of a table: its type and how many values it has. */
function writeHead(output: ByteWriter, typeCode: number, count: number): void {
  output.writeUint32(output.endianness === "little" ? (typeCode | (count << 8)) >>> 0 : ((typeCode << 24) | count) >>> 0);
}

/** Writes a table of texts, and gives its place in the file. An empty table is not written, and its place is 0. */
export function writeTextTable(output: ByteWriter, texts: readonly string[]): number {
  if (texts.length === 0) {
    return 0;
  }
  output.alignTo(SLOT_SIZE);
  const table = output.size;
  writeHead(output, BymlTypeCode.stringTable, texts.length);
  // The place of each text, from the start of the table, then the end of the last text.
  const places = output.reserve(SLOT_SIZE * (texts.length + 1));
  texts.forEach((text, index) => {
    output.setUint32At(places + SLOT_SIZE * index, output.size - table);
    output.writeBytes(textEncoder.encode(text));
    output.writeUint8(0);
  });
  output.setUint32At(places + SLOT_SIZE * texts.length, output.size - table);
  return table;
}

function typeCodeOf(value: BymlValue): number {
  if (typeof value === "string") {
    return BymlTypeCode.string;
  }
  return value.kind === "scalar" ? value.typeCode : BymlTypeCode[value.kind];
}

function placeOf(places: TextPlaces, text: string): number {
  const place = places.get(text);
  if (place === undefined) {
    throw new Error(`Internal error: "${text}" is not in its table.`);
  }
  return place;
}

export class BymlOutput {
  readonly #output: ByteWriter;
  readonly #names: TextPlaces;
  readonly #texts: TextPlaces;
  /** Null: each value is written, even when the file already has the same one. */
  readonly #numbers: ContainerNumbers | null;
  /** The places of the containers that are already written, by number. */
  readonly #containers = new Map<number, number>();
  /** The places of the numbers of 8 bytes that are already written. */
  readonly #longNumbers = new Map<string, number>();

  constructor(output: ByteWriter, names: TextPlaces, texts: TextPlaces, numbers: ContainerNumbers | null) {
    this.#output = output;
    this.#names = names;
    this.#texts = texts;
    this.#numbers = numbers;
  }

  /** Writes a list or an object with all its values, and gives its place in the file. */
  writeContainer(container: BymlContainer): number {
    const number = this.#numbers?.get(container);
    const known = number === undefined ? undefined : this.#containers.get(number);
    if (known !== undefined) {
      return known;
    }
    this.#output.alignTo(SLOT_SIZE);
    const place = this.#output.size;
    if (number !== undefined) {
      this.#containers.set(number, place);
    }
    if (container.kind === "array") {
      this.#writeList(container);
    } else {
      this.#writeObject(container);
    }
    return place;
  }

  #writeList({ items }: BymlArray): void {
    writeHead(this.#output, BymlTypeCode.array, items.length);
    items.forEach((item) => this.#output.writeUint8(typeCodeOf(item)));
    this.#output.alignTo(SLOT_SIZE);
    const slots = this.#output.reserve(SLOT_SIZE * items.length);
    items.forEach((item, index) => this.#output.setUint32At(slots + SLOT_SIZE * index, this.#writeValue(item)));
  }

  #writeObject(object: BymlHash): void {
    const fields = sortedFields(object);
    writeHead(this.#output, BymlTypeCode.hash, fields.length);
    const start = this.#output.reserve(FIELD_SIZE * fields.length);
    fields.forEach(([name, value], index) => {
      const at = start + FIELD_SIZE * index;
      const nameNumber = placeOf(this.#names, name);
      const typeCode = typeCodeOf(value);
      this.#output.setUint32At(at, this.#output.endianness === "little" ? (nameNumber | (typeCode << 24)) >>> 0 : ((nameNumber << 8) | typeCode) >>> 0);
      this.#output.setUint32At(at + SLOT_SIZE, this.#writeValue(value));
    });
  }

  /** Writes what a value needs out of its slot, and gives what goes in the slot. */
  #writeValue(value: BymlValue): number {
    if (typeof value === "string") {
      return placeOf(this.#texts, value);
    }
    switch (value.kind) {
      case "scalar":
        return this.#writeNumber(value);
      case "binary":
        return this.#writeBinary(value.data);
      case "array":
      case "hash":
        return this.writeContainer(value);
    }
  }

  #writeBinary(data: Uint8Array): number {
    this.#output.alignTo(SLOT_SIZE);
    const place = this.#output.size;
    this.#output.writeUint32(data.length);
    this.#output.writeBytes(data);
    return place;
  }

  #writeNumber({ typeCode, bytes }: BymlScalar): number {
    if (fourByteScalarCodes.has(typeCode)) {
      return new DataView(bytes.buffer, bytes.byteOffset, SLOT_SIZE).getUint32(0, true);
    }
    const description = `${typeCode}:${bytesToHex(bytes)}`;
    const known = this.#numbers === null ? undefined : this.#longNumbers.get(description);
    if (known !== undefined) {
      return known;
    }
    this.#output.alignTo(LONG_NUMBER_SIZE);
    const place = this.#output.size;
    this.#output.writeBytes(this.#output.endianness === "little" ? bytes : bytes.slice().reverse());
    this.#longNumbers.set(description, place);
    return place;
  }
}
