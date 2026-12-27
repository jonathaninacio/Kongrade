/**
 * A small mod of the folder tests/mods, and other mods that the tests make from it.
 */

import { readFileSync } from "node:fs";
import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { type JsonObject, parseJson } from "../../core/formats/json.ts";
import { requireJsonObject } from "../../core/formats/readJson.ts";

export const EXAMPLE = readBnzmap(readFileSync(new URL("../mods/race-test-plateau.bnzmap", import.meta.url)));

/** Makes the example a sublayer, without any operation. */
export const AS_SUBLAYER: JsonObject = {
  kind: "sublayer",
  map: undefined,
  scenario: undefined,
  arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
  exit: { position: { X: 0, Y: -40, Z: 0 }, direction: 0, radius: 15 },
  operations: [],
};

export function examplePatch(): JsonObject {
  return requireJsonObject(parseJson(EXAMPLE.patchText), "The example", "a patch");
}

/** The package of the example, with other fields. A field that is `undefined` is taken away. */
export function examplePackage(changes: JsonObject, preview: Uint8Array | null = null): Uint8Array {
  return writeBnzmap(JSON.stringify({ ...examplePatch(), ...changes }, null, 2), EXAMPLE.assets, preview);
}
