/**
 * Small checks and helpers for the values of the game's files.
 */

import { fieldOf } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import type { BymlRoot } from "../../patcher/dataFiles.ts";
import { encodeTaggedValue } from "../taggedValue.ts";

/** Checks that a changed object is still an object. */
export function asHash(value: BymlValue): BymlHash {
  if (!isBymlHash(value)) {
    throw new Error("internal error: changing a field did not give an object.");
  }
  return value;
}

/** Checks that a changed document is still a document. */
export function asRoot(value: BymlValue, where: string): BymlRoot {
  if (typeof value === "string" || (value.kind !== "array" && value.kind !== "hash")) {
    throw new Error(`${where} is not an object or a list.`);
  }
  return value;
}

/** The identifier of an object of a map. */
export function objectIdOf(value: BymlValue): string | undefined {
  const id = fieldOf(value, "Id");
  return typeof id === "string" ? id : undefined;
}

/** A value, for a message. */
export function show(value: BymlValue | undefined): string {
  return value === undefined ? "nothing" : JSON.stringify(encodeTaggedValue(value));
}
