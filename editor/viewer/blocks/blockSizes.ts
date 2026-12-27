/**
 * Keeps the size of a box between two limits. A tool, a field or the AI can ask for any size.
 */

import type { NumberLimits } from "../../../core/formats/readJson.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";

export function numberWithin(value: number, [low, high]: NumberLimits): number {
  return Math.min(high, Math.max(low, value));
}

/** A negative side becomes positive, and a side that is not a number becomes the smallest one. */
export function sizeWithin(size: Vector3, limits: NumberLimits): Vector3 {
  return mapVector(size, (side) => (Number.isFinite(side) ? numberWithin(Math.abs(side), limits) : limits[0]));
}

/** The middle of a new box of this size. Its bottom is a little under the point where the user clicked. */
export function middleOfBoxOn([x, y, z]: Vector3, size: Vector3, below: number): Vector3 {
  return [x, y - below + size[1] / 2, z];
}
