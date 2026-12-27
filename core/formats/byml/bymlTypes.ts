/**
 * The values of a BYML document. Most of the settings, maps and lists of the game are such documents: they are like
 * JSON, but in binary.
 *
 * A number keeps its type and its bytes (`BymlScalar`). It never becomes a number of JavaScript when the document is
 * read, so a value that nobody changed is written again exactly as it was. `bymlNumbers.ts` has the functions that read
 * and make these numbers.
 */

/** The number that says the type of a value in the file. */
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

/** The types whose value is in its slot. */
export const fourByteScalarCodes: ReadonlySet<number> = new Set([
  BymlTypeCode.boolean,
  BymlTypeCode.int32,
  BymlTypeCode.float32,
  BymlTypeCode.uint32,
  BymlTypeCode.null,
]);

/** The types whose value is too large for its slot. */
export const eightByteScalarCodes: ReadonlySet<number> = new Set([
  BymlTypeCode.int64,
  BymlTypeCode.uint64,
  BymlTypeCode.float64,
]);

/** A number, or true or false, or null. */
export interface BymlScalar {
  readonly kind: "scalar";
  readonly typeCode: number;
  /** 4 or 8 bytes, always in little-endian order. */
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
  /** The fields, in the order of the file. */
  readonly entries: ReadonlyMap<string, BymlValue>;
}

export type BymlValue = string | BymlScalar | BymlBinary | BymlArray | BymlHash;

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
