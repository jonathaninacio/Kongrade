/**
 * Reads and changes a value deep inside a BYML object. A field path says where it is: ["Links", "SwitchKeepOpen", 0].
 *
 * The original object never changes, because another scenario of the map can share it. Each function gives a new
 * object.
 */

import type { BymlValue } from "../formats/byml/bymlTypes.ts";
import type { FieldPath } from "./bnzonTypes.ts";

function describe(path: FieldPath): string {
  return path.join(".");
}

/** The field path that a text writes, such as "Links.SwitchKeepOpen.0". An empty text is the object itself. */
export function fieldPathOf(text: string): FieldPath {
  return text === "" ? [] : text.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

/** The value at `path`. It is undefined when a part of the path does not exist. */
export function getAtPath(root: BymlValue, path: FieldPath): BymlValue | undefined {
  let current: BymlValue | undefined = root;
  for (const part of path) {
    if (current === undefined || typeof current === "string") {
      return undefined;
    }
    if (typeof part === "number") {
      current = current.kind === "array" ? current.items[part] : undefined;
    } else {
      current = current.kind === "hash" ? current.entries.get(part) : undefined;
    }
  }
  return current;
}

/** Puts `value` at `path`. The last key of the path can be new. The rest of the path must exist. */
export function setAtPath(root: BymlValue, path: FieldPath, value: BymlValue): BymlValue {
  const [first, ...rest] = path;
  if (first === undefined) {
    return value;
  }
  if (typeof root === "string" || (root.kind !== "array" && root.kind !== "hash")) {
    throw new Error(`Cannot go into "${String(first)}": the value there is not an object or a list.`);
  }
  if (typeof first === "number") {
    if (root.kind !== "array") {
      throw new Error(`"${first}" is a list position, but the value there is an object.`);
    }
    const item = root.items[first];
    if (item === undefined) {
      throw new Error(`The list has no position ${first} (it has ${root.items.length} items).`);
    }
    const items = [...root.items];
    items[first] = setAtPath(item, rest, value);
    return { kind: "array", items };
  }
  if (root.kind !== "hash") {
    throw new Error(`"${first}" is a key, but the value there is a list.`);
  }
  const child = root.entries.get(first);
  if (child === undefined && rest.length > 0) {
    throw new Error(`The object has no key "${first}" (path "${describe(path)}").`);
  }
  const entries = new Map(root.entries);
  entries.set(first, child === undefined ? value : setAtPath(child, rest, value));
  return { kind: "hash", entries };
}

/** Takes out the field at `path`. The whole path must exist, and it cannot end with a place in a list. */
export function removeAtPath(root: BymlValue, path: FieldPath): BymlValue {
  const [first, ...rest] = path;
  if (first === undefined) {
    throw new Error("An empty field path cannot be removed.");
  }
  if (typeof root === "string" || (root.kind !== "array" && root.kind !== "hash")) {
    throw new Error(`Cannot go into "${String(first)}": the value there is not an object or a list.`);
  }
  if (typeof first === "number") {
    const item = root.kind === "array" ? root.items[first] : undefined;
    if (item === undefined || rest.length === 0) {
      throw new Error(`Cannot remove "${describe(path)}": only keys of objects can be removed, inside existing values.`);
    }
    const items = root.kind === "array" ? [...root.items] : [];
    items[first] = removeAtPath(item, rest);
    return { kind: "array", items };
  }
  const child = root.kind === "hash" ? root.entries.get(first) : undefined;
  if (root.kind !== "hash" || child === undefined) {
    throw new Error(`The object has no key "${first}" to remove (path "${describe(path)}").`);
  }
  const entries = new Map(root.entries);
  if (rest.length === 0) {
    entries.delete(first);
  } else {
    entries.set(first, removeAtPath(child, rest));
  }
  return { kind: "hash", entries };
}
