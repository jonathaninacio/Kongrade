/**
 * How the export writes the places, the turns, the sizes and the settings of an element: to the millimetre.
 */

import { vectorFields, type WrittenFields, writtenInteger, type WrittenPoint, writtenPoint } from "../../../core/bnzon/writtenValues.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import { AXIS_INDEXES, mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModPlacement } from "../document/modDocument.ts";

/** Two numbers closer than this are the same place, the same turn or the same size. */
const SAME_WITHIN = 1e-4;

/** A place, a turn or a size, as the patch writes it. */
export function roundedPoint(vector: Vector3): WrittenPoint {
  return writtenPoint(mapVector(vector, dataNumber));
}

/** The fields that turn an object, or an object in one of its links: `linkedObject` is then the path to it. */
export function rotateFields(rotation: Vector3, linkedObject?: string): WrittenFields {
  return roundedFields("Rotate", rotation, linkedObject);
}

/** The same for its size. */
export function scaleFields(scale: Vector3, linkedObject?: string): WrittenFields {
  return roundedFields("Scale", scale, linkedObject);
}

function roundedFields(field: string, vector: Vector3, linkedObject: string | undefined): WrittenFields {
  return vectorFields(linkedObject === undefined ? field : `${linkedObject}.${field}`, mapVector(vector, dataNumber));
}

export function isSameVector(first: Vector3, second: Vector3): boolean {
  return AXIS_INDEXES.every((axis) => Math.abs(first[axis] - second[axis]) <= SAME_WITHIN);
}

/** The "Priority" that the author chose for an element. Without one, it keeps the one of the game. */
export function priorityField({ priority }: Pick<ModPlacement, "priority">): WrittenFields {
  return { Priority: priority === undefined ? undefined : writtenInteger(priority) };
}

/** The settings of the game that the author chose for a copy. */
export function chosenSettings(placement: Pick<ModPlacement, "priority" | "waitAnim">): WrittenFields {
  const { waitAnim } = placement;
  return { ...priorityField(placement), WaitAnim: waitAnim === undefined ? undefined : writtenInteger(waitAnim) };
}

/** The fields to change, or nothing when none has a value: an empty "set" would only fill the patch. */
export function changedFields(fields: WrittenFields): WrittenFields | undefined {
  return Object.values(fields).some((value) => value !== undefined) ? fields : undefined;
}
