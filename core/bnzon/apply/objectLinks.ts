/**
 * The links of the game's objects. An object holds the objects that it is linked to, such as the switch of a door.
 */

import { listValue, objectsOf } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";

/** Changes a linked object. `link` is the name of its link, and `position` its place in that link. */
type LinkedObjectChange = (linked: BymlHash, link: string, position: number) => BymlHash;

/** Changes each object that `entries` holds in its links. `entries` are the fields of an object that is being made. */
export function changeLinkedObjects(entries: Map<string, BymlValue>, change: LinkedObjectChange): void {
  const links = entries.get("Links");
  if (!isBymlHash(links)) {
    return;
  }
  const changed = [...links.entries].map(([link, targets]): readonly [string, BymlValue] => [
    link,
    isBymlArray(targets)
      ? listValue(targets.items.map((target, position) => (isBymlHash(target) ? change(target, link, position) : target)))
      : targets,
  ]);
  entries.set("Links", { kind: "hash", entries: new Map(changed) });
}

/** Visits an object, then each object that its links hold, and so on. */
export function forEachLinkedObject(object: BymlHash, visit: (node: BymlHash) => void): void {
  visit(object);
  const links = object.entries.get("Links");
  if (isBymlHash(links)) {
    for (const targets of links.entries.values()) {
      objectsOf(targets).forEach((target) => forEachLinkedObject(target, visit));
    }
  }
}

/** The fields that name the actor of an object. */
export const ACTOR_NAME_FIELDS = ["UnitConfigName", "ObjectName", "ModelName"] as const;

/** Gives the actor `to` to the object and to its linked objects, where they have the actor `from`. */
export function renameActor(object: BymlHash, from: string, to: string): BymlHash {
  const entries = new Map(object.entries);
  for (const field of ACTOR_NAME_FIELDS) {
    if (entries.get(field) === from) {
      entries.set(field, to);
    }
  }
  changeLinkedObjects(entries, (linked) => renameActor(linked, from, to));
  return { kind: "hash", entries };
}

/** Adds to `found` each identifier that is in a value: the ones of the objects, and of their linked objects. */
export function collectIds(value: BymlValue, found: Set<string>): void {
  if (typeof value === "string") {
    return;
  }
  if (value.kind === "hash") {
    const id = value.entries.get("Id");
    if (typeof id === "string") {
      found.add(id);
    }
    value.entries.forEach((item) => collectIds(item, found));
  } else if (value.kind === "array") {
    value.items.forEach((item) => collectIds(item, found));
  }
}
