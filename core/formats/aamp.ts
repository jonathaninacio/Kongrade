/**
 * AAMP parameter archives (version 2, little-endian): the game's environment files ("Env/<Level>…genvb" holds a list
 * of profiles, ".bgenv", and their settings, ".baglccr", ".bprojgfxbase"…) are made of them.
 *
 * Layout (all numbers little-endian):
 *   - header (0x30 bytes): "AAMP", version 2, flags (1: little-endian, 2: UTF-8), file size, "pio" version, size of the
 *     type name that follows, counts of lists, objects and parameters, sizes of the data and string sections, 0;
 *   - the type name ("genv", "aglccr"…), zero-padded to 4 bytes;
 *   - lists (12 bytes: name hash, offset and count of child lists, offset and count of objects), then objects (8 bytes:
 *     name hash, offset and count of parameters), then parameters (8 bytes: name hash, then data offset on 24 bits and
 *     type on 8). Offsets count 4-byte steps from the entry that holds them; the children of one entry follow each other;
 *   - the data section (numbers, vectors, buffers), then the string section (zero-terminated, padded to 4 bytes).
 *
 * Names are CRC-32 hashes. A list of numbered items uses the hashes of "0", "1", "2"…
 *
 * The reader keeps every value as its bytes (strings as text), so a file read and written again keeps its values; the
 * writer lays the entries out breadth first, then the data, then the strings (each string once).
 */

import { crc32 } from "node:zlib";

/** The parameter types whose value is a zero-terminated string kept in the string section. */
const STRING_TYPES: ReadonlySet<number> = new Set([7, 8, 15, 20]);
/** "String64": the type of an environment profile's "name" and "file". */
export const AAMP_STRING64 = 8;

const HEADER_SIZE = 0x30;
const LIST_SIZE = 12;
const OBJECT_SIZE = 8;
const PARAMETER_SIZE = 8;

export interface AampParameter {
  readonly hash: number;
  readonly type: number;
  /** A string type's text, or the value's bytes as the file stores them. */
  readonly value: string | Uint8Array;
}

export interface AampObject {
  readonly hash: number;
  readonly parameters: readonly AampParameter[];
}

export interface AampList {
  readonly hash: number;
  readonly lists: readonly AampList[];
  readonly objects: readonly AampObject[];
}

export interface AampDocument {
  readonly version: number;
  readonly flags: number;
  readonly pioVersion: number;
  /** The type name after the header ("genv"). */
  readonly typeName: string;
  readonly root: AampList;
}

/** The hash of a name, as AAMP keys are stored. */
export function aampHash(name: string): number {
  return crc32(name) >>> 0;
}

/** The size of the bytes a value of `type` uses in the data section (strings excepted). */
function dataSize(type: number, data: DataView, offset: number): number {
  switch (type) {
    case 0:
    case 1:
    case 2:
    case 17:
      return 4;
    case 3:
      return 8;
    case 4:
      return 12;
    case 5:
    case 6:
    case 16:
      return 16;
    case 9:
    case 10:
    case 11:
    case 12:
      // Curves: 0x80 bytes each.
      return 0x80 * (type - 8);
    case 13:
    case 14:
    case 18:
    case 19: {
      // Buffers: their element count is the 4 bytes just before the data; it is kept with them.
      const count = data.getUint32(offset - 4, true);
      return 4 + count * (type === 19 ? 1 : 4);
    }
    default:
      throw new Error(`AAMP parameter type ${type} is not known.`);
  }
}

function isBuffer(type: number): boolean {
  return type === 13 || type === 14 || type === 18 || type === 19;
}

export function readAamp(bytes: Uint8Array): AampDocument {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(...bytes.subarray(0, 4));
  if (magic !== "AAMP") {
    throw new Error('This is not an AAMP file: it does not start with "AAMP".');
  }
  const version = data.getUint32(4, true);
  const flags = data.getUint32(8, true);
  if (version !== 2 || (flags & 1) === 0) {
    throw new Error(`Only little-endian AAMP files of version 2 are read (this one: version ${version}, flags ${flags}).`);
  }
  const pioVersion = data.getUint32(0x10, true);
  const typeSize = data.getUint32(0x14, true);
  const typeBytes = bytes.subarray(HEADER_SIZE, HEADER_SIZE + typeSize);
  const typeEnd = typeBytes.indexOf(0);
  const typeName = new TextDecoder().decode(typeEnd < 0 ? typeBytes : typeBytes.subarray(0, typeEnd));

  const text = (offset: number): string => {
    const end = bytes.indexOf(0, offset);
    return new TextDecoder().decode(bytes.subarray(offset, end < 0 ? bytes.length : end));
  };
  const readParameter = (offset: number): AampParameter => {
    const hash = data.getUint32(offset, true);
    const packed = data.getUint32(offset + 4, true);
    const type = packed >>> 24;
    const at = offset + (packed & 0xffffff) * 4;
    if (STRING_TYPES.has(type)) {
      return { hash, type, value: text(at) };
    }
    const size = dataSize(type, data, at);
    const start = isBuffer(type) ? at - 4 : at;
    return { hash, type, value: bytes.slice(start, start + size) };
  };
  const readObject = (offset: number): AampObject => {
    const hash = data.getUint32(offset, true);
    const first = offset + data.getUint16(offset + 4, true) * 4;
    const count = data.getUint16(offset + 6, true);
    return { hash, parameters: Array.from({ length: count }, (_, index) => readParameter(first + index * PARAMETER_SIZE)) };
  };
  const readList = (offset: number): AampList => {
    const hash = data.getUint32(offset, true);
    const firstList = offset + data.getUint16(offset + 4, true) * 4;
    const listCount = data.getUint16(offset + 6, true);
    const firstObject = offset + data.getUint16(offset + 8, true) * 4;
    const objectCount = data.getUint16(offset + 10, true);
    return {
      hash,
      lists: Array.from({ length: listCount }, (_, index) => readList(firstList + index * LIST_SIZE)),
      objects: Array.from({ length: objectCount }, (_, index) => readObject(firstObject + index * OBJECT_SIZE)),
    };
  };
  return { version, flags, pioVersion, typeName, root: readList(HEADER_SIZE + typeSize) };
}

function padded(size: number): number {
  return (size + 3) & ~3;
}

export function writeAamp(document: AampDocument): Uint8Array {
  // Breadth first: each entry's children follow each other.
  const lists: AampList[] = [document.root];
  for (let index = 0; index < lists.length; index++) {
    lists.push(...(lists[index] as AampList).lists);
  }
  const objects = lists.flatMap((list) => list.objects);
  const parameters = objects.flatMap((object) => object.parameters);

  const typeBytes = new TextEncoder().encode(document.typeName);
  const typeSize = padded(typeBytes.length + 1);
  const listsStart = HEADER_SIZE + typeSize;
  const objectsStart = listsStart + lists.length * LIST_SIZE;
  const parametersStart = objectsStart + objects.length * OBJECT_SIZE;
  const dataStart = parametersStart + parameters.length * PARAMETER_SIZE;

  // The data section: each value aligned to 4 bytes (a buffer's count first, the parameter pointing after it).
  const dataOffsets: number[] = [];
  let dataSize = 0;
  for (const parameter of parameters) {
    if (typeof parameter.value === "string") {
      dataOffsets.push(-1);
      continue;
    }
    dataOffsets.push(dataStart + dataSize + (isBuffer(parameter.type) ? 4 : 0));
    dataSize += padded(parameter.value.length);
  }
  const stringsStart = dataStart + dataSize;
  // The string section: each text once.
  const stringOffsets = new Map<string, number>();
  const stringParts: Uint8Array[] = [];
  let stringsSize = 0;
  for (const parameter of parameters) {
    if (typeof parameter.value === "string" && !stringOffsets.has(parameter.value)) {
      const encoded = new TextEncoder().encode(parameter.value);
      stringOffsets.set(parameter.value, stringsStart + stringsSize);
      stringParts.push(encoded);
      stringsSize += padded(encoded.length + 1);
    }
  }

  const total = stringsStart + stringsSize;
  const bytes = new Uint8Array(total);
  const data = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("AAMP"), 0);
  const header = [document.version, document.flags, total, document.pioVersion, typeSize, lists.length, objects.length, parameters.length, dataSize, stringsSize, 0];
  header.forEach((value, index) => data.setUint32(4 + index * 4, value, true));
  bytes.set(typeBytes, HEADER_SIZE);

  const step = (from: number, to: number, limit: number): number => {
    const distance = (to - from) / 4;
    if (distance < 0 || distance > limit) {
      throw new Error("This AAMP document is too large to write.");
    }
    return distance;
  };
  let nextList = 1;
  let nextObject = 0;
  lists.forEach((list, index) => {
    const at = listsStart + index * LIST_SIZE;
    data.setUint32(at, list.hash, true);
    data.setUint16(at + 4, list.lists.length === 0 ? 0 : step(at, listsStart + nextList * LIST_SIZE, 0xffff), true);
    data.setUint16(at + 6, list.lists.length, true);
    data.setUint16(at + 8, list.objects.length === 0 ? 0 : step(at, objectsStart + nextObject * OBJECT_SIZE, 0xffff), true);
    data.setUint16(at + 10, list.objects.length, true);
    nextList += list.lists.length;
    nextObject += list.objects.length;
  });
  let nextParameter = 0;
  objects.forEach((object, index) => {
    const at = objectsStart + index * OBJECT_SIZE;
    data.setUint32(at, object.hash, true);
    data.setUint16(at + 4, object.parameters.length === 0 ? 0 : step(at, parametersStart + nextParameter * PARAMETER_SIZE, 0xffff), true);
    data.setUint16(at + 6, object.parameters.length, true);
    nextParameter += object.parameters.length;
  });
  parameters.forEach((parameter, index) => {
    const at = parametersStart + index * PARAMETER_SIZE;
    const target = typeof parameter.value === "string" ? (stringOffsets.get(parameter.value) as number) : (dataOffsets[index] as number);
    data.setUint32(at, parameter.hash, true);
    data.setUint32(at + 4, ((parameter.type & 0xff) << 24) | step(at, target, 0xffffff), true);
    if (typeof parameter.value !== "string") {
      bytes.set(parameter.value, isBuffer(parameter.type) ? target - 4 : target);
    }
  });
  let stringAt = stringsStart;
  for (const part of stringParts) {
    bytes.set(part, stringAt);
    stringAt += padded(part.length + 1);
  }
  return bytes;
}

/** A parameter's new value: a number (f32, s32, u32), a boolean, or a vector's or colour's numbers. */
export type AampValue = number | boolean | readonly number[];

/** How many numbers a vector type holds (vec2, vec3, vec4, colour, quaternion). */
const VECTOR_SIZES: ReadonlyMap<number, number> = new Map([
  [3, 2],
  [4, 3],
  [5, 4],
  [6, 4],
  [16, 4],
]);

function encodedValue(parameter: AampParameter, value: AampValue, name: string): Uint8Array {
  const bytes = new Uint8Array(typeof parameter.value === "string" ? 0 : parameter.value.length);
  const data = new DataView(bytes.buffer);
  const size = VECTOR_SIZES.get(parameter.type);
  if (parameter.type === 0 && typeof value === "boolean") {
    data.setUint32(0, value ? 1 : 0, true);
  } else if (parameter.type === 1 && typeof value === "number" && Number.isFinite(value)) {
    data.setFloat32(0, value, true);
  } else if (parameter.type === 2 && typeof value === "number" && Number.isInteger(value)) {
    data.setInt32(0, value, true);
  } else if (parameter.type === 17 && typeof value === "number" && Number.isInteger(value) && value >= 0) {
    data.setUint32(0, value, true);
  } else if (size !== undefined && Array.isArray(value) && value.length === size && value.every((number) => Number.isFinite(number))) {
    (value as readonly number[]).forEach((number, index) => data.setFloat32(index * 4, number, true));
  } else {
    const wanted =
      parameter.type === 0 ? "true or false" : parameter.type === 1 ? "a number" : parameter.type === 2 || parameter.type === 17 ? "a whole number" : size !== undefined ? `${size} numbers` : "a value this tool cannot write";
    throw new Error(`the setting ${name} takes ${wanted}.`);
  }
  return bytes;
}

/** The document with the parameters `values` names (by hash) set; each must be in it. */
export function withAampValues(document: AampDocument, values: ReadonlyMap<number, AampValue>): AampDocument {
  const found = new Set<number>();
  const name = (hash: number): string => hash.toString(16).padStart(8, "0");
  const object = (entry: AampObject): AampObject => ({
    ...entry,
    parameters: entry.parameters.map((parameter) => {
      const value = values.get(parameter.hash);
      if (value === undefined) {
        return parameter;
      }
      found.add(parameter.hash);
      return { ...parameter, value: encodedValue(parameter, value, name(parameter.hash)) };
    }),
  });
  const list = (entry: AampList): AampList => ({ ...entry, lists: entry.lists.map(list), objects: entry.objects.map(object) });
  const root = list(document.root);
  const missing = [...values.keys()].filter((hash) => !found.has(hash));
  if (missing.length > 0) {
    throw new Error(`no setting ${missing.map(name).join(", ")} in this file.`);
  }
  return { ...document, root };
}
