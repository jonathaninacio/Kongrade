/**
 * Turns the values of a patch into values of the game, and back.
 *
 * A patch is JSON, which has only one kind of number. The game has several, and it reads a number of the wrong kind as
 * nonsense. So each number of a patch says its kind, in an object with one key:
 *
 *   { "$f32": -97.8 }     a number with decimals, on 32 bits. Most of the numbers of the game are of this kind.
 *   { "$f64": 1.5 }       the same, on 64 bits.
 *   { "$i32": -3 }        a whole number.
 *   { "$u32": 7 }         a whole number that is never negative.
 *   { "$i64": "-12" }     the same two, on 64 bits. They are texts, because JSON does not keep all the digits of such a
 *   large number. { "$u64": "12" }
 *   { "$bool": true }     true or false.
 *   { "$null": null }     no value.
 *   { "$binary": "0a1b" } some bytes, in hexadecimal.
 *   { "$raw": { "type": 210, "hex": "0000c07f" } }   the exact bytes of a number that JSON cannot write.
 *
 * A text, a list and an object are written as usual. The game also has names that start with "$", such as "$parent". So
 * an object that has only one key, and whose key looks like a kind of number, is written { "$hash": { ... } }.
 */

import { type BymlScalar, BymlTypeCode, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "../formats/json.ts";
import type { WrittenFields, WrittenValue } from "./writtenValues.ts";

type NumberTag = "$f32" | "$f64" | "$i32" | "$u32" | "$i64" | "$u64" | "$bool" | "$null";

interface NumberKind {
  /** The type of the number in the files of the game. */
  readonly typeCode: number;
  /** Its size, in bytes. */
  readonly size: 4 | 8;
  /** What its value must be in a patch: the end of an error. */
  readonly expected: string;
}

const NUMBER_KINDS: Readonly<Record<NumberTag, NumberKind>> = {
  $f32: { typeCode: BymlTypeCode.float32, size: 4, expected: "a number a 32-bit float can hold" },
  $f64: { typeCode: BymlTypeCode.float64, size: 8, expected: "a number" },
  $i32: { typeCode: BymlTypeCode.int32, size: 4, expected: "a whole number from -2147483648 to 2147483647" },
  $u32: { typeCode: BymlTypeCode.uint32, size: 4, expected: "a whole number from 0 to 4294967295" },
  $i64: { typeCode: BymlTypeCode.int64, size: 8, expected: "a whole number that fits in 64 bits, written as text" },
  $u64: { typeCode: BymlTypeCode.uint64, size: 8, expected: "a whole number that fits in 64 bits and is not negative, written as text" },
  $bool: { typeCode: BymlTypeCode.boolean, size: 4, expected: "true or false" },
  $null: { typeCode: BymlTypeCode.null, size: 4, expected: "null" },
};

const BYTES = "$binary";
const EXACT_NUMBER = "$raw";
const OBJECT = "$hash";
const HEXADECIMAL = /^(?:[0-9a-fA-F]{2})*$/;
/** A whole number of 64 bits has 20 digits at most. */
const LARGE_NUMBER = /^-?\d{1,20}$/;

function isNumberTag(key: string): key is NumberTag {
  return Object.hasOwn(NUMBER_KINDS, key);
}

function isTag(key: string): boolean {
  return isNumberTag(key) || key === BYTES || key === EXACT_NUMBER || key === OBJECT;
}

/** The only key of an object, when it says a kind of value. */
function tagOf(object: JsonObject | WrittenFields): string | null {
  const [key, ...others] = Object.keys(object);
  return key !== undefined && others.length === 0 && isTag(key) ? key : null;
}

/** Turns a value of a patch into a value of the game. `where` is its place in the patch, for the errors. */
export function decodeTaggedValue(json: JsonValue, where: string): BymlValue {
  if (typeof json === "string") {
    return json;
  }
  if (isJsonList(json)) {
    return { kind: "array", items: json.map((item, index) => decodeTaggedValue(item, `${where}[${index}]`)) };
  }
  if (!isJsonObject(json)) {
    const value = JSON.stringify(json);
    throw new Error(`${where}: ${value} has no type. Write for example { "$f32": ${value} } or { "$i32": ... }.`);
  }
  const tag = tagOf(json);
  return tag === null ? decodeFields(json, where) : decodeTagged(tag, json[tag] ?? null, where);
}

function decodeFields(object: JsonObject, where: string): BymlValue {
  const fields = Object.entries(object).flatMap(([key, value]) => (value === undefined ? [] : [[key, decodeTaggedValue(value, `${where}.${key}`)] as const]));
  return { kind: "hash", entries: new Map(fields) };
}

/** Reads the value of an object that has only one key, `tag`. */
function decodeTagged(tag: string, value: JsonValue, where: string): BymlValue {
  if (isNumberTag(tag)) {
    const number = numberFrom(tag, value);
    if (number === null) {
      throw new Error(`${where}: "${tag}" needs ${NUMBER_KINDS[tag].expected}, not ${JSON.stringify(value)}.`);
    }
    return number;
  }
  if (tag === BYTES) {
    return { kind: "binary", data: bytesFrom(value, `${where}: "${BYTES}"`) };
  }
  if (!isJsonObject(value)) {
    throw new Error(`${where}: "${tag}" needs an object.`);
  }
  return tag === EXACT_NUMBER ? decodeExactNumber(value, where) : decodeFields(value, where);
}

/** Null: the value is not of this kind. */
function numberFrom(tag: NumberTag, value: JsonValue): BymlScalar | null {
  const { typeCode, size } = NUMBER_KINDS[tag];
  const bytes = new Uint8Array(size);
  return writeNumber(new DataView(bytes.buffer), tag, value) ? { kind: "scalar", typeCode, bytes } : null;
}

/**
 * Writes a number, then checks that it can be read again. When it cannot, the value does not fit this kind, and the
 * result is false.
 */
function writeNumber(view: DataView, tag: NumberTag, value: JsonValue): boolean {
  if (tag === "$bool" && typeof value === "boolean") {
    view.setUint32(0, value ? 1 : 0, true);
    return true;
  }
  if (typeof value === "number") {
    return writeUsualNumber(view, tag, value);
  }
  if (typeof value === "string" && LARGE_NUMBER.test(value)) {
    return writeLargeNumber(view, tag, BigInt(value));
  }
  return tag === "$null" && value === null;
}

function writeUsualNumber(view: DataView, tag: NumberTag, value: number): boolean {
  switch (tag) {
    case "$f32":
      view.setFloat32(0, value, true);
      return Number.isFinite(view.getFloat32(0, true));
    case "$f64":
      view.setFloat64(0, value, true);
      return Number.isFinite(value);
    case "$i32":
      view.setInt32(0, value, true);
      return view.getInt32(0, true) === value;
    case "$u32":
      view.setUint32(0, value, true);
      return view.getUint32(0, true) === value;
    default:
      return false;
  }
}

function writeLargeNumber(view: DataView, tag: NumberTag, value: bigint): boolean {
  switch (tag) {
    case "$i64":
      view.setBigInt64(0, value, true);
      return view.getBigInt64(0, true) === value;
    case "$u64":
      view.setBigUint64(0, value, true);
      return view.getBigUint64(0, true) === value;
    default:
      return false;
  }
}

function bytesFrom(value: JsonValue | undefined, where: string): Uint8Array {
  if (typeof value !== "string" || !HEXADECIMAL.test(value)) {
    throw new Error(`${where} needs hexadecimal text, with two digits per byte.`);
  }
  return new Uint8Array(Buffer.from(value, "hex"));
}

function decodeExactNumber({ type, hex }: JsonObject, where: string): BymlScalar {
  const kind = Object.values(NUMBER_KINDS).find(({ typeCode }) => typeCode === type);
  if (kind === undefined) {
    throw new Error(`${where}: "${EXACT_NUMBER}" needs a known "type", not ${JSON.stringify(type)}.`);
  }
  const bytes = bytesFrom(hex, `${where}: the "hex" of "${EXACT_NUMBER}"`);
  if (bytes.length !== kind.size) {
    throw new Error(`${where}: "${EXACT_NUMBER}" type ${kind.typeCode} needs ${kind.size} bytes.`);
  }
  return { kind: "scalar", typeCode: kind.typeCode, bytes };
}

/** Turns a value of the game into a value of a patch. */
export function encodeTaggedValue(value: BymlValue): WrittenValue {
  if (typeof value === "string") {
    return value;
  }
  switch (value.kind) {
    case "scalar":
      return encodeNumber(value);
    case "binary":
      return { $binary: hexOf(value.data) };
    case "array":
      return value.items.map(encodeTaggedValue);
    case "hash": {
      const fields = encodeFields(value.entries);
      return tagOf(fields) === null ? fields : { $hash: fields };
    }
  }
}

/** Turns the fields of an object of the game into fields of a patch. */
export function encodeFields(entries: Iterable<readonly [string, BymlValue]>): WrittenFields {
  return Object.fromEntries([...entries].map(([key, value]) => [key, encodeTaggedValue(value)]));
}

function hexOf(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

/** A number that JSON cannot write is written with its bytes. */
function encodeNumber(scalar: BymlScalar): WrittenValue {
  return usualForm(scalar) ?? { $raw: { type: scalar.typeCode, hex: hexOf(scalar.bytes) } };
}

/** Null: JSON cannot write this number, or its type is not known. */
function usualForm({ typeCode, bytes }: BymlScalar): WrittenValue | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  switch (typeCode) {
    case BymlTypeCode.float32:
      return Number.isFinite(view.getFloat32(0, true)) ? { $f32: view.getFloat32(0, true) } : null;
    case BymlTypeCode.float64:
      return Number.isFinite(view.getFloat64(0, true)) ? { $f64: view.getFloat64(0, true) } : null;
    case BymlTypeCode.int32:
      return { $i32: view.getInt32(0, true) };
    case BymlTypeCode.uint32:
      return { $u32: view.getUint32(0, true) };
    case BymlTypeCode.int64:
      return { $i64: view.getBigInt64(0, true).toString() };
    case BymlTypeCode.uint64:
      return { $u64: view.getBigUint64(0, true).toString() };
    case BymlTypeCode.boolean:
      return view.getUint32(0, true) <= 1 ? { $bool: view.getUint32(0, true) === 1 } : null;
    case BymlTypeCode.null:
      return view.getUint32(0, true) === 0 ? { $null: null } : null;
    default:
      return null;
  }
}
