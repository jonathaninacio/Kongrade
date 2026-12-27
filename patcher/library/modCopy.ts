/**
 * Keeps two mods that say that they are the same one, but that come from two authors: the second one becomes a mod of
 * its own.
 *
 * The id of a mod is in the names of all that it puts in the game: its objects, its bananas, its saved switches. So the
 * copy has an id of its own, and neither mod touches the other one, or its save. The patch also has the names of the
 * pieces of ground, and they change too.
 */

import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { namespaceMark } from "../../core/bnzon/namespaceMark.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { isJsonList, isJsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import { requireJsonList, requireJsonObject } from "../../core/formats/readJson.ts";

/** The id of the copy. It is always the same for an author, so that the next version of the mod updates the copy. */
export function copyNamespace(id: string, author: string): string {
  return `${id}/copy by ${author}`;
}

/** The same package, with the id `id`. */
export function packageAsCopy(bytes: Uint8Array, id: string): Uint8Array {
  const { patch, patchText, assets, preview } = readBnzmap(bytes);
  const [oldMark, newMark] = [pieceMark(patch.idNamespace), pieceMark(id)];
  const unmarked = unmarkedPieces(patch, oldMark);
  const json = requireJsonObject(parseJson(patchText), "The patch of the mod", "an object");
  const operations = requireJsonList(json["operations"], "The operations of the mod", "a list").map((operation) =>
    withTexts(operation, (text) => (unmarked.has(text) ? `${newMark}${text}` : text.replaceAll(oldMark, newMark))),
  );
  return writeBnzmap(JSON.stringify({ ...json, idNamespace: id, operations }, null, 2), assets, preview);
}

/** The start of the names that the editor gives to the pieces of ground of a mod. */
function pieceMark(id: string): string {
  return `Kg${namespaceMark(id)}_`;
}

/** The names of the pieces that the author named by hand. */
function unmarkedPieces({ operations }: BnzonPatch, mark: string): ReadonlySet<string> {
  const names = operations.flatMap((operation) => (operation.operation === "addVoxelPiece" ? [operation.name] : []));
  return new Set(names.filter((name) => !name.startsWith(mark)));
}

/** The same value, with all its texts changed. */
function withTexts(value: JsonValue, change: (text: string) => string): JsonValue {
  if (typeof value === "string") {
    return change(value);
  }
  if (isJsonList(value)) {
    return value.map((item) => withTexts(item, change));
  }
  if (isJsonObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withTexts(item ?? null, change)]));
  }
  return value;
}
