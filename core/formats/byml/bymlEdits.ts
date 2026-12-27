/**
 * Makes changed copies of BYML values. The original value never changes, because other maps and scenarios can share it.
 */

import { type BymlArray, type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "./bymlTypes.ts";

/** The same object, with these fields added or replaced. */
export function withFields(object: BymlHash, fields: Iterable<readonly [string, BymlValue]>): BymlHash {
  return { kind: "hash", entries: new Map([...object.entries, ...fields]) };
}

export function listValue(items: readonly BymlValue[]): BymlArray {
  return { kind: "array", items };
}

/** The items of a list. A value that is not a list has none. */
export function itemsOf(value: BymlValue | undefined): readonly BymlValue[] {
  return isBymlArray(value) ? value.items : [];
}

/** The items of a list that are objects. */
export function objectsOf(value: BymlValue | undefined): readonly BymlHash[] {
  return itemsOf(value).filter((item) => isBymlHash(item));
}

/** A field of an object. A value that is not an object has none. */
export function fieldOf(value: BymlValue | undefined, name: string): BymlValue | undefined {
  return isBymlHash(value) ? value.entries.get(name) : undefined;
}
