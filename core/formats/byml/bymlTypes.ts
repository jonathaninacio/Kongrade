/**
 * The values of a BYML document, as typed TypeScript data.
 *
 * BYML ("binary YAML") is the game's format for structured data: maps, settings, lists. A document is a tree of
 * hashes (key → value), arrays, strings and numbers.
 *
 * To rewrite a file without changing anything the game can see, numbers keep their exact type code and their exact
 * 4 or 8 bytes (`BymlScalar`). We never turn them into JavaScript numbers on reading: a float, an integer and a boolean
 * stay what they were, bit for bit. Helpers turn them into numbers when the code needs to read or change one.
 */

/** Type codes used in BYML. */
export const BymlTypeCode = {
  string: 0xa0,
  binary: 0xa1,
  array: 0xc0,
  hash: 0xc1,
  stringTable: 0xc2,
  boolean: 0xd0,
  int32: 0xd1,
  float32: 0xd2,
  uint32: 0xd3,
  int64: 0xd4,
  uint64: 0xd5,
  float64: 0xd6,
  null: 0xff,
} as const;

/** Scalar type codes whose value is stored inside the 4-byte slot. */
export const fourByteScalarCodes: ReadonlySet<number> = new Set([
  BymlTypeCode.boolean,
  BymlTypeCode.int32,
  BymlTypeCode.float32,
  BymlTypeCode.uint32,
  BymlTypeCode.null,
]);

/** Scalar type codes whose 8-byte value is stored elsewhere; the slot holds its offset. */
export const eightByteScalarCodes: ReadonlySet<number> = new Set([
  BymlTypeCode.int64,
  BymlTypeCode.uint64,
  BymlTypeCode.float64,
]);

/** A number, a boolean or null, with its exact type code and its bytes in little-endian order. */
export interface BymlScalar {
  readonly kind: "scalar";
  readonly typeCode: number;
  /** 4 bytes for the 4-byte types, 8 bytes for the 8-byte types; always little-endian. */
  readonly bytes: Uint8Array;
}

export interface BymlBinary {
  readonly kind: "binary";
  readonly data: Uint8Array;
}

export interface BymlArray {
  readonly kind: "array";
  readonly items: readonly BymlValue[];
}

export interface BymlHash {
  readonly kind: "hash";
  /** The entries in the order of the file (the writer sorts keys by their UTF-8 bytes, as the game needs). */
  readonly entries: ReadonlyMap<string, BymlValue>;
}

/** Strings are plain JavaScript strings. */
export type BymlValue = string | BymlScalar | BymlBinary | BymlArray | BymlHash;

/** A whole document: its version and its root (an array or a hash, or nothing). */
export interface BymlDocument {
  readonly version: number;
  readonly endianness: "little" | "big";
  readonly root: BymlArray | BymlHash | null;
}

export function isBymlHash(value: BymlValue | undefined): value is BymlHash {
  return typeof value === "object" && value.kind === "hash";
}

export function isBymlArray(value: BymlValue | undefined): value is BymlArray {
  return typeof value === "object" && value.kind === "array";
}

export function isBymlScalar(value: BymlValue | undefined): value is BymlScalar {
  return typeof value === "object" && value.kind === "scalar";
}
