/**
 * Reads the fields of an object of a map, as the game writes them.
 */

import { encodeTaggedValue } from "../../../core/bnzon/taggedValue.ts";
import { fieldOf, objectsOf } from "../../../core/formats/byml/bymlEdits.ts";
import { booleanOf, vectorOf } from "../../../core/formats/byml/bymlNumbers.ts";
import { type BymlHash, isBymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { JsonObject } from "../../../core/formats/json.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";

const LINKS = "Links";

/** Null: the object has no text there, or an empty one. */
export function textIn(object: BymlHash, field: string): string | null {
  const text = object.entries.get(field);
  return typeof text === "string" && text !== "" ? text : null;
}

export function isTrueIn(object: BymlHash, field: string): boolean {
  return booleanOf(object.entries.get(field)) === true;
}

export function positionOf(object: BymlHash): Vector3 {
  return vectorOf(object.entries.get("Translate")) ?? [0, 0, 0];
}

export function placementOf(object: BymlHash): Placement {
  return {
    position: positionOf(object),
    rotation: vectorOf(object.entries.get("Rotate")) ?? [0, 0, 0],
    scale: vectorOf(object.entries.get("Scale")) ?? [1, 1, 1],
  };
}

/** All the fields of an object but its links, as a patch writes them. */
export function writtenFieldsOf(object: BymlHash): JsonObject {
  return Object.fromEntries([...object.entries].filter(([field]) => field !== LINKS).map(([field, value]) => [field, encodeTaggedValue(value)]));
}

/** The names of the links of an object. */
export function linkNamesOf(object: BymlHash): string[] {
  const links = object.entries.get(LINKS);
  return isBymlHash(links) ? [...links.entries.keys()] : [];
}

/** The targets of a link. The game writes a whole copy of each target in the link. */
export function targetsOf(object: BymlHash, link: string): readonly BymlHash[] {
  return objectsOf(fieldOf(object.entries.get(LINKS), link));
}
