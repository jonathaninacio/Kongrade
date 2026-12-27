/**
 * How an element is placed in the map: moved, turned and stretched. The game stretches it first, then turns it around
 * X, then Y, then Z, then moves it.
 */

import { DEGREES } from "./angles.ts";
import { type Box, boxAround, cornersOf } from "./box.ts";
import { mapVector, type Vector3 } from "./vector3.ts";

export interface Placement {
  readonly position: Vector3;
  /** In degrees. */
  readonly rotation: Vector3;
  readonly scale: Vector3;
}

/**
 * A change of frame, as three rows of four numbers. A row gives one coordinate of the new point: the first three
 * numbers are multiplied by the coordinates of the old point, and the last one is added.
 */
export type Affine = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

/** An element that is flatter than this cannot be turned back into its own frame. */
const FLAT = 1e-12;

/** The change from the frame of an element to the frame where it is placed. */
export function affineOf({ position, rotation, scale }: Placement): Affine {
  const [cosX, cosY, cosZ] = mapVector(rotation, (angle) => Math.cos(angle * DEGREES));
  const [sinX, sinY, sinZ] = mapVector(rotation, (angle) => Math.sin(angle * DEGREES));
  const [scaleX, scaleY, scaleZ] = scale;
  return [
    cosZ * cosY * scaleX, (cosZ * sinY * sinX - sinZ * cosX) * scaleY, (cosZ * sinY * cosX + sinZ * sinX) * scaleZ, position[0],
    sinZ * cosY * scaleX, (sinZ * sinY * sinX + cosZ * cosX) * scaleY, (sinZ * sinY * cosX - cosZ * sinX) * scaleZ, position[1],
    -sinY * scaleX, cosY * sinX * scaleY, cosY * cosX * scaleZ, position[2],
  ];
}

export function applyAffine(matrix: Affine, [x, y, z]: Vector3): Vector3 {
  return [
    matrix[0] * x + matrix[1] * y + matrix[2] * z + matrix[3],
    matrix[4] * x + matrix[5] * y + matrix[6] * z + matrix[7],
    matrix[8] * x + matrix[9] * y + matrix[10] * z + matrix[11],
  ];
}

/** Where a point of an element is in the map. The point is in the frame of the element. */
export function pointOn(placement: Placement, point: Vector3): Vector3 {
  return applyAffine(affineOf(placement), point);
}

/** A point of the map, in the frame of an element. A flat element has no such point: the answer is then its middle. */
export function pointFrom(placement: Placement, point: Vector3): Vector3 {
  const [width, height, depth] = placement.scale;
  return Math.abs(width * height * depth) < FLAT ? [0, 0, 0] : applyAffine(invertAffine(affineOf(placement)), point);
}

/** The box, along the axes of the map, that has all of a placed box. */
export function placedBox(box: Box, placement: Placement): Box {
  const toMap = affineOf(placement);
  return boxAround(cornersOf(box).map((corner) => applyAffine(toMap, corner)));
}

/** The change in the other direction. */
export function invertAffine([a, b, c, moveX, d, e, f, moveY, g, h, i, moveZ]: Affine): Affine {
  const size = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(size) < FLAT) {
    throw new Error("This placement has a zero scale: it cannot be inverted.");
  }
  const xRow: Vector3 = [(e * i - f * h) / size, (c * h - b * i) / size, (b * f - c * e) / size];
  const yRow: Vector3 = [(f * g - d * i) / size, (a * i - c * g) / size, (c * d - a * f) / size];
  const zRow: Vector3 = [(d * h - e * g) / size, (b * g - a * h) / size, (a * e - b * d) / size];
  const moveOf = (row: Vector3): number => -(row[0] * moveX + row[1] * moveY + row[2] * moveZ);
  return [...xRow, moveOf(xRow), ...yRow, moveOf(yRow), ...zRow, moveOf(zRow)];
}

/** One change that does `first`, then `second`. */
export function chainAffine(first: Affine, second: Affine): Affine {
  const [xx, xy, xz, moveX, yx, yy, yz, moveY, zx, zy, zz, moveZ] = first;
  // Each sum starts from 0, so that it is never -0. With -0, an angle that is read from the matrix could be -180
  // instead of 180.
  const rowOf = (x: number, y: number, z: number, move: number): readonly [number, number, number, number] => [
    0 + x * xx + y * yx + z * zx,
    0 + x * xy + y * yy + z * zy,
    0 + x * xz + y * yz + z * zz,
    move + x * moveX + y * moveY + z * moveZ,
  ];
  return [
    ...rowOf(second[0], second[1], second[2], second[3]),
    ...rowOf(second[4], second[5], second[6], second[7]),
    ...rowOf(second[8], second[9], second[10], second[11]),
  ];
}
