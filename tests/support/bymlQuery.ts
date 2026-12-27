/**
 * Reads values in the data files of the game (BYML), by the path of their fields.
 */

import assert from "node:assert/strict";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { parseFieldPath } from "../../core/bnzon/reading/readField.ts";
import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { type BymlValue, isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import type { JsonValue } from "../../core/formats/json.ts";

/** What a data file holds. The test fails when there is no file, or an empty one. */
export function readRoot(data: Uint8Array | undefined, name = "the file"): BymlValue {
  assert.ok(data !== undefined, `no file "${name}"`);
  const { root } = readByml(data);
  assert.ok(root !== null, `"${name}" is empty`);
  return root;
}

/** What a file of an archive holds. The test fails when the archive does not have the file. */
export function rootIn(files: ReadonlyMap<string, Uint8Array>, path: string): BymlValue {
  return readRoot(files.get(path), path);
}

/** The value at `path`, such as "0.ObjectList.1.Id", as a patch writes it. The test fails when there is none. */
export function valueAt(root: BymlValue, path: string): JsonValue {
  const value = getAtPath(root, parseFieldPath(path, "test"));
  assert.ok(value !== undefined, `no value at "${path}"`);
  return encodeTaggedValue(value);
}

/** The text of a field of an object. Null when the object has no such text. */
export function textIn(object: BymlValue, field: string): string | null {
  const value = isBymlHash(object) ? object.entries.get(field) : undefined;
  return typeof value === "string" ? value : null;
}

/** The items of the list at `path`, or of `root` itself without a path. The test fails when there is no list. */
export function itemsAt(root: BymlValue, path?: string): readonly BymlValue[] {
  const value = path === undefined ? root : getAtPath(root, parseFieldPath(path, "test"));
  assert.ok(isBymlArray(value), `no list at "${path ?? ""}"`);
  return value.items;
}

export function countAt(root: BymlValue, path: string): number {
  return itemsAt(root, path).length;
}
