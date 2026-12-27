/**
 * Reads the numbers of a BYML value, and makes values from numbers. It does the same for true and false.
 *
 * A BYML number has a type: a decimal number (float32), a whole number (int32) or a positive whole number (uint32). The
 * functions that read give `undefined` when the value is not there, or when it has another type.
 */

import type { Vector3 } from "../../geometry/vector3.ts";
import { type BymlHash, type BymlScalar, BymlTypeCode, type BymlValue, isBymlHash, isBymlScalar } from "./bymlTypes.ts";

/** A number of any of the three types. */
export function numberOf(value: BymlValue | undefined): number | undefined {
  if (!isBymlScalar(value) || value.bytes.length < 4) {
    return undefined;
  }
  const view = new DataView(value.bytes.buffer, value.bytes.byteOffset, 4);
  switch (value.typeCode) {
    case BymlTypeCode.float32:
      return view.getFloat32(0, true);
    case BymlTypeCode.int32:
      return view.getInt32(0, true);
    case BymlTypeCode.uint32:
      return view.getUint32(0, true);
    default:
      return undefined;
  }
}

export function float32Of(value: BymlValue | undefined): number | undefined {
  return isBymlScalar(value) && value.typeCode === BymlTypeCode.float32 ? numberOf(value) : undefined;
}

export function int32Of(value: BymlValue | undefined): number | undefined {
  return isBymlScalar(value) && value.typeCode === BymlTypeCode.int32 ? numberOf(value) : undefined;
}

/** True or false. A value of another type gives `undefined`. */
export function booleanOf(value: BymlValue | undefined): boolean | undefined {
  return isBymlScalar(value) && value.typeCode === BymlTypeCode.boolean ? value.bytes.some((byte) => byte !== 0) : undefined;
}

/** A point, a size or a turn: the numbers X, Y and Z. */
export function vectorOf(value: BymlValue | undefined): Vector3 | undefined {
  if (!isBymlHash(value)) {
    return undefined;
  }
  const [x, y, z] = ["X", "Y", "Z"].map((axis) => numberOf(value.entries.get(axis)));
  return x === undefined || y === undefined || z === undefined ? undefined : [x, y, z];
}

/**
 * Reads a number that must be there. `readNumber` says which type it must have, and `where` names it in the refusal.
 */
export function requireNumber(value: BymlValue | undefined, readNumber: typeof numberOf, where: string): number {
  const number = readNumber(value);
  if (number === undefined) {
    throw new Error(`${where} is missing or has the wrong type.`);
  }
  return number;
}

/** Reads a point or a size that must be there, like `requireNumber`. */
export function requireVector(value: BymlValue | undefined, readNumber: typeof numberOf, where: string): Vector3 {
  if (!isBymlHash(value)) {
    throw new Error(`${where} is not an object { X, Y, Z }.`);
  }
  const read = (axis: string): number => requireNumber(value.entries.get(axis), readNumber, `${where}.${axis}`);
  return [read("X"), read("Y"), read("Z")];
}

export function float32Value(value: number): BymlScalar {
  return scalar(BymlTypeCode.float32, (view) => view.setFloat32(0, value, true));
}

export function int32Value(value: number): BymlScalar {
  return scalar(BymlTypeCode.int32, (view) => view.setInt32(0, value, true));
}

export function booleanValue(value: boolean): BymlScalar {
  return scalar(BymlTypeCode.boolean, (view) => view.setUint32(0, value ? 1 : 0, true));
}

export function hashValue(entries: Iterable<readonly [string, BymlValue]>): BymlHash {
  return { kind: "hash", entries: new Map(entries) };
}

export function vectorValue([x, y, z]: Vector3, valueOf: (value: number) => BymlScalar = float32Value): BymlHash {
  return hashValue([
    ["X", valueOf(x)],
    ["Y", valueOf(y)],
    ["Z", valueOf(z)],
  ]);
}

function scalar(typeCode: number, write: (view: DataView) => void): BymlScalar {
  const bytes = new Uint8Array(4);
  write(new DataView(bytes.buffer));
  return { kind: "scalar", typeCode, bytes };
}
