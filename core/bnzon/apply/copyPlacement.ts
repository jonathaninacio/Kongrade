/**
 * Puts a copied object at its new place, with the objects that its links hold.
 *
 * The linked objects that an earlier operation has copied stay where that operation put them. They are given as
 * `fixed`.
 */

import { vectorOf, vectorValue } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import type { CopyObjectOperation } from "../bnzonTypes.ts";
import { fieldPathOf, getAtPath, setAtPath } from "../fieldPath.ts";
import { turnPoint, turnRotation } from "../turnAround.ts";
import { asHash } from "./bymlFields.ts";
import { changeRailPoints, withRailPoints } from "./copiedRails.ts";
import { changeLinkedObjects } from "./objectLinks.ts";

/** How the place of an object changes. */
interface PlaceChange {
  readonly point: (at: Vector3) => Vector3;
  readonly rotation?: (degrees: Vector3) => Vector3;
}

function withPlaceChanged(object: BymlHash, change: PlaceChange, fixed: ReadonlySet<BymlHash>): BymlHash {
  if (fixed.has(object)) {
    return object;
  }
  const entries = new Map(object.entries);
  const position = vectorOf(entries.get("Translate"));
  const rotation = vectorOf(entries.get("Rotate"));
  if (position !== undefined) {
    entries.set("Translate", vectorValue(change.point(position)));
  }
  if (rotation !== undefined && change.rotation !== undefined) {
    entries.set("Rotate", vectorValue(change.rotation(rotation)));
  }
  changeRailPoints(entries, change.point, (node) => withPlaceChanged(node, change, fixed));
  changeLinkedObjects(entries, (linked) => withPlaceChanged(linked, change, fixed));
  return { kind: "hash", entries };
}

/**
 * Moves the copy to `moveTo`. Its linked objects keep their distance to it, except the ones that the operation places.
 */
export function movedCopy(copy: BymlHash, moveTo: Vector3, operation: CopyObjectOperation, fixed: ReadonlySet<BymlHash>): BymlHash {
  const from = vectorOf(copy.entries.get("Translate"));
  if (from === undefined) {
    throw new Error("moveTo needs an object with a Translate of three 32-bit floats.");
  }
  let moved = withPlaceChanged(copy, { point: (at) => mapVector(at, (value, axis) => moveTo[axis] + (value - from[axis])) }, fixed);
  const placeOf = (offset: Vector3): Vector3 => mapVector(offset, (value, axis) => moveTo[axis] + value);
  for (const [linkPath, offset] of operation.linkedOffsets ?? []) {
    const path = fieldPathOf(linkPath);
    if (!isBymlHash(getAtPath(moved, path))) {
      throw new Error(`linkedOffsets names "${linkPath}", but the copied object has no linked object there.`);
    }
    moved = asHash(setAtPath(moved, [...path, "Translate"], vectorValue(placeOf(offset))));
  }
  for (const [railPath, offsets] of operation.railPoints ?? []) {
    moved = withRailPoints(moved, railPath, offsets.map(placeOf));
  }
  return moved;
}

/** Turns the copy around the vertical line through `center`, by `degrees`. */
export function turnedCopy(copy: BymlHash, center: Vector3, degrees: number, fixed: ReadonlySet<BymlHash>): BymlHash {
  return withPlaceChanged(copy, { point: (at) => turnPoint(at, center, degrees), rotation: (rotation) => turnRotation(rotation, degrees) }, fixed);
}
