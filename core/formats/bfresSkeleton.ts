/**
 * The matrices of a BFRES model's bones in its rest pose (see core/formats/bfres.ts). A bone's matrix is translation ×
 * rotation × scale, after its parent's matrix. Euler angles turn around X first, then Y, then Z.
 */

import type { BfresBone, BfresSkeleton, Vector3 } from "./bfres.ts";

/** A 4 × 4 matrix, column by column (as in WebGL and three.js). */
export type Matrix4 = Float64Array;

function identity(): Matrix4 {
  const matrix = new Float64Array(16);
  matrix[0] = matrix[5] = matrix[10] = matrix[15] = 1;
  return matrix;
}

/** a × b (b is applied first). */
export function multiply(a: Matrix4, b: Matrix4): Matrix4 {
  const result = new Float64Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += (a[k * 4 + row] ?? 0) * (b[column * 4 + k] ?? 0);
      }
      result[column * 4 + row] = sum;
    }
  }
  return result;
}

/** The rotation of a bone as a 3 × 3 matrix, row by row. */
export function rotationRows(rotation: BfresBone["rotation"], mode: BfresSkeleton["rotation"]): number[] {
  if (mode === "quaternion") {
    const [x, y, z, w] = rotation;
    return [
      1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
      2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
      2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
    ];
  }
  // Rz × Ry × Rx: around X first, then Y, then Z.
  const [cx, cy, cz] = [Math.cos(rotation[0]), Math.cos(rotation[1]), Math.cos(rotation[2])];
  const [sx, sy, sz] = [Math.sin(rotation[0]), Math.sin(rotation[1]), Math.sin(rotation[2])];
  return [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
}

/** translation × rotation × scale. */
export function boneLocalMatrix(bone: BfresBone, mode: BfresSkeleton["rotation"]): Matrix4 {
  const rows = rotationRows(bone.rotation, mode);
  const matrix = identity();
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      matrix[column * 4 + row] = (rows[row * 3 + column] ?? 0) * (bone.scale[column] ?? 1);
    }
  }
  matrix[12] = bone.translation[0];
  matrix[13] = bone.translation[1];
  matrix[14] = bone.translation[2];
  return matrix;
}

/** Each bone's matrix in the model's frame (its parents' matrices applied). */
export function boneWorldMatrices(skeleton: BfresSkeleton): Matrix4[] {
  const result: (Matrix4 | undefined)[] = new Array(skeleton.bones.length);
  const worldOf = (index: number, depth: number): Matrix4 => {
    const known = result[index];
    if (known !== undefined) {
      return known;
    }
    const bone = skeleton.bones[index];
    if (bone === undefined || depth > skeleton.bones.length) {
      throw new Error(`The skeleton's bone ${index} is missing or its parents make a loop.`);
    }
    const local = boneLocalMatrix(bone, skeleton.rotation);
    const world = bone.parentIndex < 0 ? local : multiply(worldOf(bone.parentIndex, depth + 1), local);
    result[index] = world;
    return world;
  };
  return skeleton.bones.map((_, index) => worldOf(index, 0));
}

/** Where a joint is in the model's frame, in its rest pose; null when the skeleton has no joint of that name. */
export function jointPosition(skeleton: BfresSkeleton, name: string): Vector3 | null {
  const index = skeleton.bones.findIndex((bone) => bone.name === name);
  const matrix = index < 0 ? undefined : boneWorldMatrices(skeleton)[index];
  return matrix === undefined ? null : [matrix[12] ?? 0, matrix[13] ?? 0, matrix[14] ?? 0];
}
