/**
 * Turning things around the vertical, for the placing of a sublayer (core/bnzon/placeSublayer.ts): a point around a
 * centre, and a rotation as the game writes it ("Rotate", degrees, applied Z then Y then X: the matrix Rz·Ry·Rx, as
 * Create draws it, editor/renderer/creatorScene.ts `placeCopy`) turned by a further angle around the vertical
 * (Ry(turn)·Rz·Ry·Rx). A direction (degrees around the vertical, 0 = +Z) turns by adding the angle: the point (sin d,
 * cos d) turned by t is (sin(d + t), cos(d + t)).
 */

import type { Vector3 } from "../voxel/voxelGrid.ts";

const RADIANS = Math.PI / 180;
/** Rounded to 1/10000 of a unit: what a 32-bit float keeps anyway, and no noise such as 1e-14. */
const tidy = (value: number): number => {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? 0 : rounded;
};

/** `point` turned by `degrees` around the vertical through `centre`. */
export function turnPoint(point: Vector3, centre: Vector3, degrees: number): Vector3 {
  const angle = degrees * RADIANS;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point[0] - centre[0];
  const dz = point[2] - centre[2];
  return [tidy(centre[0] + dx * cos + dz * sin), point[1], tidy(centre[2] - dx * sin + dz * cos)];
}

/** An angle in [0, 360). */
export function wrapDegrees(degrees: number): number {
  const wrapped = tidy(((degrees % 360) + 360) % 360);
  return wrapped === 360 ? 0 : wrapped;
}

type Matrix = readonly [number, number, number, number, number, number, number, number, number];

const multiply = (a: Matrix, b: Matrix): Matrix => {
  const at = (m: Matrix, row: number, column: number): number => m[row * 3 + column]!;
  const cell = (row: number, column: number): number => at(a, row, 0) * at(b, 0, column) + at(a, row, 1) * at(b, 1, column) + at(a, row, 2) * at(b, 2, column);
  return [cell(0, 0), cell(0, 1), cell(0, 2), cell(1, 0), cell(1, 1), cell(1, 2), cell(2, 0), cell(2, 1), cell(2, 2)];
};
const aroundX = (radians: number): Matrix => [1, 0, 0, 0, Math.cos(radians), -Math.sin(radians), 0, Math.sin(radians), Math.cos(radians)];
const aroundY = (radians: number): Matrix => [Math.cos(radians), 0, Math.sin(radians), 0, 1, 0, -Math.sin(radians), 0, Math.cos(radians)];
const aroundZ = (radians: number): Matrix => [Math.cos(radians), -Math.sin(radians), 0, Math.sin(radians), Math.cos(radians), 0, 0, 0, 1];

/** A point of an object's own frame, turned by the object's rotation ("Rotate", degrees, the matrix Rz·Ry·Rx). */
export function rotatePoint(point: Vector3, rotation: Vector3): Vector3 {
  const [x, y, z] = rotation.map((value) => value * RADIANS) as [number, number, number];
  const m = multiply(aroundZ(z), multiply(aroundY(y), aroundX(x)));
  return [
    m[0] * point[0] + m[1] * point[1] + m[2] * point[2],
    m[3] * point[0] + m[4] * point[1] + m[5] * point[2],
    m[6] * point[0] + m[7] * point[1] + m[8] * point[2],
  ];
}

/** A game rotation (degrees, Z then Y then X) turned by `degrees` around the vertical. */
export function turnRotation(rotation: Vector3, degrees: number): Vector3 {
  // Only a turn around the vertical: the angles add (kept exact).
  if (rotation[0] === 0 && rotation[2] === 0) {
    return [0, wrapDegrees(rotation[1] + degrees), 0];
  }
  const [x, y, z] = rotation.map((value) => value * RADIANS) as [number, number, number];
  const m = multiply(aroundY(degrees * RADIANS), multiply(aroundZ(z), multiply(aroundY(y), aroundX(x))));
  // Read back as Rz·Ry·Rx (three.js's "ZYX" order).
  const m20 = Math.min(1, Math.max(-1, m[6]));
  const newY = Math.asin(-m20);
  let newX: number;
  let newZ: number;
  if (Math.abs(m20) < 0.9999999) {
    newX = Math.atan2(m[7], m[8]);
    newZ = Math.atan2(m[3], m[0]);
  } else {
    newX = 0;
    newZ = Math.atan2(-m[1], m[4]);
  }
  return [tidy(newX / RADIANS), tidy(newY / RADIANS), tidy(newZ / RADIANS)];
}
