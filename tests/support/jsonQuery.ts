/**
 * Reads and changes values in JSON: a patch, a saved mod, or an object of the game as a patch writes it.
 *
 * A path is a list of keys and of places in lists, such as `"placements", 0, "label"`.
 */

import assert from "node:assert/strict";
import { isJsonList, isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { asSaved } from "./asSaved.ts";

type PathPart = string | number;

/** The value at a path. Undefined when there is none. */
export function jsonAt(value: JsonValue | undefined, ...path: readonly PathPart[]): JsonValue | undefined {
  return path.reduce<JsonValue | undefined>((holder, part) => {
    if (typeof part === "number") {
      return isJsonList(holder) ? holder.at(part) : undefined;
    }
    return isJsonObject(holder) ? holder[part] : undefined;
  }, value);
}

/** The object at a path. The test fails when there is none. */
export function objectAt(value: JsonValue | undefined, ...path: readonly PathPart[]): JsonObject {
  const found = jsonAt(value, ...path);
  assert.ok(isJsonObject(found), `no object at "${path.join(".")}"`);
  return found;
}

/** The objects of the list at a path. The test fails when there is no list, or when it holds something else. */
export function objectsAt(value: JsonValue | undefined, ...path: readonly PathPart[]): readonly JsonObject[] {
  const found = jsonAt(value, ...path);
  assert.ok(isJsonList(found), `no list at "${path.join(".")}"`);
  return found.map((item) => objectAt(item));
}

/**
 * The number at a path, written as it is or with its size, such as `{ $f32: 2 }`. The test fails when there is none.
 */
export function jsonNumberAt(value: JsonValue | undefined, ...path: readonly PathPart[]): number {
  const found = jsonAt(value, ...path);
  const number = jsonAt(found, "$f32") ?? jsonAt(found, "$i32") ?? jsonAt(found, "$u32") ?? found;
  assert.ok(typeof number === "number", `no number at "${path.join(".")}"`);
  return number;
}

/** A copy of a value with another one at a path. With `undefined`, the copy has nothing there. */
export function withJsonAt(value: JsonValue | undefined, path: readonly PathPart[], changed: JsonValue | undefined): JsonValue {
  const [part, ...rest] = path;
  if (part === undefined) {
    assert.ok(changed !== undefined);
    return changed;
  }
  const inside = rest.length === 0 ? changed : withJsonAt(jsonAt(value, part), rest, changed);
  if (typeof part === "number") {
    assert.ok(isJsonList(value) && inside !== undefined, `no list for the place ${part}`);
    return value.map((item, index) => (index === part ? inside : item));
  }
  return { ...objectAt(value), [part]: inside };
}

/** A saved mod where one field of an element has another value. The path starts at the element. */
export function savedWith(mod: object, elementId: string, path: readonly PathPart[], changed: JsonValue | undefined): JsonValue {
  const saved = asSaved(mod);
  const index = objectsAt(saved, "placements").findIndex((placement) => placement["id"] === elementId);
  assert.notEqual(index, -1, `no element "${elementId}"`);
  return withJsonAt(saved, ["placements", index, ...path], changed);
}

/** The text of a patch where one field has another value. */
export function patchWith(text: string, path: readonly PathPart[], changed: JsonValue): string {
  return JSON.stringify(withJsonAt(parseJson(text), path, changed));
}

/** The operations of a patch, as its text has them. */
export function operationsOf(text: string): readonly JsonObject[] {
  return objectsAt(parseJson(text), "operations");
}

/** The files that a patch has the game load with the map. The test fails when it has no such operation. */
export function preloadEntriesOf(operations: readonly JsonObject[]): readonly JsonValue[] {
  const entries = jsonAt(operations.find((operation) => operation["operation"] === "addPreloadEntries"), "entries");
  assert.ok(isJsonList(entries), "nothing is preloaded");
  return entries;
}

/** The X, Y and Z of a field, such as a place or a turn. */
export function axesAt(value: JsonValue | undefined, ...path: readonly PathPart[]): Vector3 {
  return [jsonNumberAt(value, ...path, "X"), jsonNumberAt(value, ...path, "Y"), jsonNumberAt(value, ...path, "Z")];
}

/** The objects that an object of the game has in a link. Empty when it does not have the link. */
export function linkedObjects(object: JsonValue | undefined, link: string): readonly JsonObject[] {
  return jsonAt(object, "Links", link) === undefined ? [] : objectsAt(object, "Links", link);
}

/** The names of the links of an object of the game. */
export function namesOfLinks(object: JsonValue | undefined): string[] {
  return Object.keys(jsonAt(object, "Links") ?? {}).sort();
}
