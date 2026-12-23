/**
 * How BYML values are written in a .bnzon patch (JSON).
 *
 * JSON has one kind of number, but the game uses several (32-bit float, 32-bit integer, boolean...), and the game
 * reads a value with the wrong type as garbage. So every number in a patch carries its type, as an object with one
 * "tag" key:
 *
 *   "Some text"                 a string
 *   { "$f32": -97.8 }           32-bit float          { "$f64": 1.5 }         64-bit float
 *   { "$i32": -3 }              32-bit signed integer  { "$u32": 7 }           32-bit unsigned integer
 *   { "$i64": "-12" }           64-bit signed integer  { "$u64": "12" }        64-bit unsigned integer (text: JSON
 *                                                                              numbers cannot hold all 64-bit values)
 *   { "$bool": true }           boolean                { "$null": null }       null
 *   { "$binary": "0a1b" }       binary data, in hexadecimal
 *   { "$raw": { "type": 210, "hex": "0000c07f" } }   exact bytes of a scalar (for example a NaN float)
 *   [ ... ]                     an array
 *   { "Key": ..., ... }         a hash
 *
 * A hash whose only key looks like a tag (for example a hash with just "$f32") is written { "$hash": { ... } }, so it
 * cannot be mistaken for a number. The game uses keys that start with "$" (for example "$parent"), so tags are only
 * recognised when they are the only key of the object.
 */

import { BymlTypeCode, type BymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";

export type TaggedJson = string | number | boolean | null | TaggedJson[] | { [key: string]: TaggedJson };

const HASH_WRAPPER = "$hash";

type ScalarTag = "$f32" | "$f64" | "$i32" | "$u32" | "$i64" | "$u64" | "$bool" | "$null";

const typeCodeByTag: Readonly<Record<ScalarTag, number>> = {
  $f32: BymlTypeCode.float32,
  $f64: BymlTypeCode.float64,
  $i32: BymlTypeCode.int32,
  $u32: BymlTypeCode.uint32,
  $i64: BymlTypeCode.int64,
  $u64: BymlTypeCode.uint64,
  $bool: BymlTypeCode.boolean,
  $null: BymlTypeCode.null,
};

const RESERVED_SINGLE_KEYS: ReadonlySet<string> = new Set([
  ...Object.keys(typeCodeByTag),
  "$binary",
  "$raw",
  HASH_WRAPPER,
]);

function isScalarTag(key: string): key is ScalarTag {
  return Object.hasOwn(typeCodeByTag, key);
}

function bytesOf(size: 4 | 8, fill: (view: DataView) => void): Uint8Array {
  const bytes = new Uint8Array(size);
  fill(new DataView(bytes.buffer));
  return bytes;
}

/** Builds a scalar from a tag and its JSON value; `where` names the place in the patch for error messages. */
function scalarFromTag(tag: ScalarTag, value: TaggedJson, where: string): BymlScalar {
  const typeCode = typeCodeByTag[tag];
  const fail = (expected: string): never => {
    throw new Error(`${where}: "${tag}" needs ${expected}, not ${JSON.stringify(value)}.`);
  };
  const scalar = (bytes: Uint8Array): BymlScalar => ({ kind: "scalar", typeCode, bytes });
  switch (tag) {
    case "$f32":
      return typeof value === "number" && Number.isFinite(Math.fround(value)) ? scalar(bytesOf(4, (view) => view.setFloat32(0, value, true))) : fail("a number a 32-bit float can hold");
    case "$f64":
      return typeof value === "number" && Number.isFinite(value) ? scalar(bytesOf(8, (view) => view.setFloat64(0, value, true))) : fail("a number");
    case "$i32":
      return typeof value === "number" && Number.isInteger(value) && value >= -(2 ** 31) && value < 2 ** 31
        ? scalar(bytesOf(4, (view) => view.setInt32(0, value, true)))
        : fail("a whole number from -2147483648 to 2147483647");
    case "$u32":
      return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 2 ** 32
        ? scalar(bytesOf(4, (view) => view.setUint32(0, value, true)))
        : fail("a whole number from 0 to 4294967295");
    case "$i64":
    case "$u64": {
      if (typeof value !== "string" || !/^-?\d+$/.test(value)) {
        return fail("a whole number written as text");
      }
      const big = BigInt(value);
      const fits = tag === "$i64" ? big >= -(2n ** 63n) && big < 2n ** 63n : big >= 0n && big < 2n ** 64n;
      if (!fits) {
        return fail(`a value that fits in ${tag === "$i64" ? "a signed" : "an unsigned"} 64-bit integer`);
      }
      return scalar(
        bytesOf(8, (view) => (tag === "$i64" ? view.setBigInt64(0, big, true) : view.setBigUint64(0, big, true))),
      );
    }
    case "$bool":
      return typeof value === "boolean"
        ? scalar(bytesOf(4, (view) => view.setUint32(0, value ? 1 : 0, true)))
        : fail("true or false");
    case "$null":
      return value === null ? scalar(new Uint8Array(4)) : fail("null");
  }
}

function hexToBytes(hex: string, where: string): Uint8Array {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(hex)) {
    throw new Error(`${where}: "${hex}" is not hexadecimal text with two digits per byte.`);
  }
  return new Uint8Array(Buffer.from(hex, "hex"));
}

/** Turns a JSON value of a patch into a BYML value. `where` names the place in the patch, for error messages. */
export function decodeTaggedValue(json: TaggedJson, where: string): BymlValue {
  if (typeof json === "string") {
    return json;
  }
  if (typeof json === "number" || typeof json === "boolean" || json === null) {
    throw new Error(
      `${where}: ${JSON.stringify(json)} has no type. Write for example { "$f32": ${JSON.stringify(json)} } or { "$i32": ... }.`,
    );
  }
  if (Array.isArray(json)) {
    return { kind: "array", items: json.map((item, index) => decodeTaggedValue(item, `${where}[${index}]`)) };
  }
  const keys = Object.keys(json);
  const onlyKey = keys.length === 1 ? keys[0] : undefined;
  if (onlyKey !== undefined && RESERVED_SINGLE_KEYS.has(onlyKey)) {
    const inner = json[onlyKey] ?? null;
    if (isScalarTag(onlyKey)) {
      return scalarFromTag(onlyKey, inner, where);
    }
    if (onlyKey === "$binary") {
      if (typeof inner !== "string") {
        throw new Error(`${where}: "$binary" needs hexadecimal text.`);
      }
      return { kind: "binary", data: hexToBytes(inner, where) };
    }
    if (onlyKey === "$raw") {
      return decodeRawScalar(inner, where);
    }
    if (typeof inner !== "object" || inner === null || Array.isArray(inner)) {
      throw new Error(`${where}: "$hash" needs an object.`);
    }
    return decodeHash(inner, where);
  }
  return decodeHash(json, where);
}

function decodeHash(json: { [key: string]: TaggedJson }, where: string): BymlValue {
  const entries = new Map<string, BymlValue>();
  for (const [key, value] of Object.entries(json)) {
    entries.set(key, decodeTaggedValue(value, `${where}.${key}`));
  }
  return { kind: "hash", entries };
}

function decodeRawScalar(inner: TaggedJson, where: string): BymlScalar {
  if (typeof inner !== "object" || inner === null || Array.isArray(inner)) {
    throw new Error(`${where}: "$raw" needs an object { "type": <type code>, "hex": "<bytes>" }.`);
  }
  const typeCode = inner["type"];
  const hex = inner["hex"];
  if (typeof typeCode !== "number" || typeof hex !== "string") {
    throw new Error(`${where}: "$raw" needs a number "type" and a text "hex".`);
  }
  const bytes = hexToBytes(hex, where);
  const expectedSize = Object.values(typeCodeByTag).includes(typeCode)
    ? typeCode === BymlTypeCode.int64 || typeCode === BymlTypeCode.uint64 || typeCode === BymlTypeCode.float64
      ? 8
      : 4
    : undefined;
  if (expectedSize === undefined || bytes.length !== expectedSize) {
    throw new Error(`${where}: "$raw" type ${typeCode} needs ${expectedSize ?? "a known type and"} bytes.`);
  }
  return { kind: "scalar", typeCode, bytes };
}

/** Turns a BYML value into the JSON of a patch (the reverse of `decodeTaggedValue`). */
export function encodeTaggedValue(value: BymlValue): TaggedJson {
  if (typeof value === "string") {
    return value;
  }
  switch (value.kind) {
    case "binary":
      return { $binary: Buffer.from(value.data).toString("hex") };
    case "array":
      return value.items.map(encodeTaggedValue);
    case "hash": {
      const object: { [key: string]: TaggedJson } = {};
      for (const [key, item] of value.entries) {
        object[key] = encodeTaggedValue(item);
      }
      const keys = Object.keys(object);
      const onlyKey = keys.length === 1 ? keys[0] : undefined;
      return onlyKey !== undefined && RESERVED_SINGLE_KEYS.has(onlyKey) ? { [HASH_WRAPPER]: object } : object;
    }
    case "scalar":
      return encodeScalar(value);
  }
}

function encodeScalar(scalar: BymlScalar): TaggedJson {
  const view = new DataView(scalar.bytes.buffer, scalar.bytes.byteOffset, scalar.bytes.byteLength);
  const raw = (): TaggedJson => ({ $raw: { type: scalar.typeCode, hex: Buffer.from(scalar.bytes).toString("hex") } });
  switch (scalar.typeCode) {
    case BymlTypeCode.float32: {
      const number = view.getFloat32(0, true);
      // A float that JSON cannot hold (NaN, infinity), or that does not come back to the same bits, keeps its bytes.
      const back = bytesOf(4, (target) => target.setFloat32(0, number, true));
      return Number.isFinite(number) && Buffer.compare(back, scalar.bytes) === 0 ? { $f32: number } : raw();
    }
    case BymlTypeCode.float64: {
      const number = view.getFloat64(0, true);
      const back = bytesOf(8, (target) => target.setFloat64(0, number, true));
      return Number.isFinite(number) && Buffer.compare(back, scalar.bytes) === 0 ? { $f64: number } : raw();
    }
    case BymlTypeCode.int32:
      return { $i32: view.getInt32(0, true) };
    case BymlTypeCode.uint32:
      return { $u32: view.getUint32(0, true) };
    case BymlTypeCode.int64:
      return { $i64: view.getBigInt64(0, true).toString() };
    case BymlTypeCode.uint64:
      return { $u64: view.getBigUint64(0, true).toString() };
    case BymlTypeCode.boolean: {
      const word = view.getUint32(0, true);
      return word === 0 || word === 1 ? { $bool: word === 1 } : raw();
    }
    case BymlTypeCode.null:
      return view.getUint32(0, true) === 0 ? { $null: null } : raw();
    default:
      return raw();
  }
}
