/**
 * Three numbers, one for each axis X, Y and Z: a place, a size, a stretch or three angles. The whole project uses this
 * type, on the game's side as on the editor's.
 */

export type Vector3 = readonly [number, number, number];

/** The number of an axis in a `Vector3`: 0 for X, 1 for Y, 2 for Z. */
export type AxisIndex = 0 | 1 | 2;

export const AXIS_INDEXES: readonly AxisIndex[] = [0, 1, 2];

/** Changes each of the three numbers. Unlike `map` of a list, the result is still a `Vector3`. */
export function mapVector(vector: Vector3, change: (value: number, axis: AxisIndex) => number): Vector3 {
  return [change(vector[0], 0), change(vector[1], 1), change(vector[2], 2)];
}

/** Makes a `Vector3` from what `valueOf` gives for each axis. */
export function vectorFrom(valueOf: (axis: AxisIndex) => number): Vector3 {
  return [valueOf(0), valueOf(1), valueOf(2)];
}

/** The step from `from` to `to`. */
export function stepBetween(from: Vector3, to: Vector3): Vector3 {
  return [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
}

/** The dot product. It is 0 when the two vectors are at a right angle. */
export function dotProduct(first: Vector3, second: Vector3): number {
  return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}
