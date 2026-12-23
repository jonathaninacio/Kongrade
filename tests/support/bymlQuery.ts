/**
 * Reads values in BYML trees by field path, for test checks, without forcing any type.
 */

import assert from "node:assert/strict";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { parseFieldPath } from "../../core/bnzon/parseBnzon.ts";
import { encodeTaggedValue, type TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { isBymlArray, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";

/** The value at `path` ("Translate.Y", "0.ObjectList.1.Id"), written as patch JSON; fails the test when missing. */
export function valueAt(root: BymlValue, path: string): TaggedJson {
  const value = getAtPath(root, parseFieldPath(path, "test"));
  assert.ok(value !== undefined, `no value at "${path}"`);
  return encodeTaggedValue(value);
}

/** The number of items of the list at `path`; fails the test when there is no list there. */
export function countAt(root: BymlValue, path: string): number {
  const value = getAtPath(root, parseFieldPath(path, "test"));
  assert.ok(isBymlArray(value), `no list at "${path}"`);
  return value.items.length;
}
