/**
 * "Add a copy": a mod that says it is one of the list, but from another author, added beside it.
 * Everything a mod puts in the game (its objects, its bananas, its saved switches) is named from its own name space
 * (`idNamespace`): the copy gets one of its own, so that neither touches the other nor its save. Its voxel pieces, named in
 * the patch itself, get names of their own too.
 */

import { readBnzmap, writeBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { namespaceMark } from "../core/bnzon/namespaceMark.ts";

/** The name space of `author`'s copy of the mod `id`: always the same one, so that the author's next version updates it. */
export function copyNamespace(id: string, author: string): string {
  return `${id}/copy by ${author}`;
}

function withNames(value: unknown, rename: (name: string) => string): unknown {
  if (typeof value === "string") {
    return rename(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => withNames(item, rename));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withNames(item, rename)]));
  }
  return value;
}

/** The package `bytes` as a mod of its own, in the name space `id`. */
export function packageAsCopy(bytes: Uint8Array, id: string): Uint8Array {
  const { patch, patchText, assets, preview } = readBnzmap(bytes);
  const before = `Kg${namespaceMark(patch.idNamespace)}_`;
  const after = `Kg${namespaceMark(id)}_`;
  // The names an author gave by hand, without the mark of the mod.
  const byHand = new Set(patch.operations.flatMap((operation) => (operation.operation === "addVoxelPiece" && !operation.name.startsWith(before) ? [operation.name] : [])));
  const json = JSON.parse(patchText) as Record<string, unknown>;
  const operations = withNames(json["operations"], (name) => (byHand.has(name) ? `${after}${name}` : name.replaceAll(before, after)));
  return writeBnzmap(JSON.stringify({ ...json, idNamespace: id, operations }, null, 2), assets, preview);
}
