/**
 * Where the bones of a model are when nothing moves them.
 *
 * A bone scales, then turns, then moves, and then follows its parent. Three angles turn around X first, then around Y,
 * then around Z.
 */

import { invertAffine } from "../../geometry/affine.ts";
import { type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import type { BfresBone, BfresSkeleton, RotationKind } from "./modelTypes.ts";

/** A 4 × 4 matrix, column by column, as three.js has them. */
export type Matrix4 = Float64Array;
/** The last column of a matrix is the place that it gives. It starts at this number of the matrix. */
const PLACE_AT = 12;

export function placeOfMatrix(matrix: Matrix4): Vector3 {
  return vectorFrom((axis) => matrix[PLACE_AT + axis] ?? 0);
}

/** The matrix that applies `second`, then `first`. */
export function multiply(first: Matrix4, second: Matrix4): Matrix4 {
  const result = new Float64Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let index = 0; index < 4; index++) {
        sum += (first[index * 4 + row] ?? 0) * (second[column * 4 + index] ?? 0);
      }
      result[column * 4 + row] = sum;
    }
  }
  return result;
}

/** The matrix that undoes this one. Neither has a perspective: the last row is 0, 0, 0, 1. */
export function inverseOf(matrix: Matrix4): Matrix4 {
  const at = (row: number, column: number): number => matrix[column * 4 + row] ?? 0;
  const [a, b, c, x, d, e, f, y, g, h, i, z] = invertAffine([
    at(0, 0), at(0, 1), at(0, 2), at(0, 3),
    at(1, 0), at(1, 1), at(1, 2), at(1, 3),
    at(2, 0), at(2, 1), at(2, 2), at(2, 3),
  ]);
  return Float64Array.of(a, d, g, 0, b, e, h, 0, c, f, i, 0, x, y, z, 1);
}

/** The turn of a bone, as a matrix of 3 × 3 numbers, row by row. */
export function rotationRows(rotation: BfresBone["rotation"], kind: RotationKind): number[] {
  if (kind === "quaternion") {
    const [x, y, z, w] = rotation;
    return [
      1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
      2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
      2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
    ];
  }
  const [cx, cy, cz] = [Math.cos(rotation[0]), Math.cos(rotation[1]), Math.cos(rotation[2])];
  const [sx, sy, sz] = [Math.sin(rotation[0]), Math.sin(rotation[1]), Math.sin(rotation[2])];
  return [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
}

/** The matrix of a bone in the frame of its parent. */
export function boneLocalMatrix({ scale, rotation, translation }: BfresBone, kind: RotationKind): Matrix4 {
  const rows = rotationRows(rotation, kind);
  const matrix = new Float64Array(16);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      matrix[column * 4 + row] = (rows[row * 3 + column] ?? 0) * (scale[column] ?? 1);
    }
  }
  matrix.set([...translation, 1], PLACE_AT);
  return matrix;
}

/** The matrix of each bone in the frame of the model. */
export function boneWorldMatrices(skeleton: BfresSkeleton): Matrix4[] {
  const known = new Map<number, Matrix4>();
  const matrixOf = (index: number, depth: number): Matrix4 => {
    const bone = skeleton.bones[index];
    if (bone === undefined || depth > skeleton.bones.length) {
      throw new Error(`The skeleton's bone ${index} is missing or its parents make a loop.`);
    }
    const local = boneLocalMatrix(bone, skeleton.rotation);
    const matrix = known.get(index) ?? (bone.parentIndex < 0 ? local : multiply(matrixOf(bone.parentIndex, depth + 1), local));
    known.set(index, matrix);
    return matrix;
  };
  return skeleton.bones.map((_, index) => matrixOf(index, 0));
}

/** Where a joint is in the frame of the model. Null: the skeleton has no joint with this name. */
export function jointPosition(skeleton: BfresSkeleton, name: string): Vector3 | null {
  const index = skeleton.bones.findIndex((bone) => bone.name === name);
  const matrix = index < 0 ? undefined : boneWorldMatrices(skeleton)[index];
  return matrix === undefined ? null : placeOfMatrix(matrix);
}
