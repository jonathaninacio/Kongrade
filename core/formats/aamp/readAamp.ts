/**
 * Reads an AAMP file. It keeps each value as its bytes, so writing the file again never changes a value.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { HEADER, ITEM_SIZES, LENGTH_SIZE, LIST, LITTLE_ENDIAN_FLAG, MAGIC, OBJECT, PARAMETER, STEP, TEXT_TYPES, VALUE_SIZES, VERSION } from "./aampLayout.ts";
import type { AampDocument, AampList, AampObject, AampParameter } from "./aampTypes.ts";

export function readAamp(bytes: Uint8Array): AampDocument {
  const file = new ByteReader(bytes);
  if (new TextDecoder().decode(bytes.subarray(0, MAGIC.length)) !== MAGIC) {
    throw new Error('This is not an AAMP file: it does not start with "AAMP".');
  }
  const version = file.readUint32(HEADER.version);
  const flags = file.readUint32(HEADER.flags);
  if (version !== VERSION || (flags & LITTLE_ENDIAN_FLAG) === 0) {
    throw new Error(`Only little-endian AAMP files of version 2 are read (this one: version ${version}, flags ${flags}).`);
  }
  return {
    version,
    flags,
    pioVersion: file.readUint32(HEADER.pioVersion),
    typeName: file.readZeroTerminatedString(HEADER.size),
    root: readList(file, HEADER.size + file.readUint32(HEADER.typeNameSize)),
  };
}

/**
 * Reads the children of a list or of an object. `first` is where the entry says where they are, and `count` how many.
 */
function readChildren<Child>(
  file: ByteReader,
  entry: number,
  first: number,
  count: number,
  size: number,
  read: (file: ByteReader, at: number) => Child,
): Child[] {
  const start = entry + file.readUint16(entry + first) * STEP;
  return Array.from({ length: file.readUint16(entry + count) }, (_, index) => read(file, start + index * size));
}

function readList(file: ByteReader, at: number): AampList {
  return {
    hash: file.readUint32(at + LIST.hash),
    lists: readChildren(file, at, LIST.firstList, LIST.listCount, LIST.size, readList),
    objects: readChildren(file, at, LIST.firstObject, LIST.objectCount, OBJECT.size, readObject),
  };
}

function readObject(file: ByteReader, at: number): AampObject {
  return {
    hash: file.readUint32(at + OBJECT.hash),
    parameters: readChildren(file, at, OBJECT.firstParameter, OBJECT.parameterCount, PARAMETER.size, readParameter),
  };
}

function readParameter(file: ByteReader, at: number): AampParameter {
  const hash = file.readUint32(at + PARAMETER.hash);
  const valueAndType = file.readUint32(at + PARAMETER.valueAndType);
  const type = valueAndType >>> 24;
  const valueAt = at + (valueAndType & 0xffffff) * STEP;
  return { hash, type, value: TEXT_TYPES.has(type) ? file.readZeroTerminatedString(valueAt) : readValue(file, type, valueAt) };
}

/** The bytes of a value that is not a text. */
function readValue(file: ByteReader, type: number, at: number): Uint8Array {
  const itemSize = ITEM_SIZES.get(type);
  if (itemSize !== undefined) {
    const lengthAt = at - LENGTH_SIZE;
    return file.readBytes(lengthAt, LENGTH_SIZE + file.readUint32(lengthAt) * itemSize).slice();
  }
  const size = VALUE_SIZES.get(type);
  if (size === undefined) {
    throw new Error(`AAMP parameter type ${type} is not known.`);
  }
  return file.readBytes(at, size).slice();
}
