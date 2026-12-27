/**
 * Turns points and objects.
 *
 * An object of the game has three angles, in degrees. The game turns it around X first, then around Y, then around Z.
 */

import { DEGREES } from "../geometry/angles.ts";
import { dotProduct, mapVector, type Vector3 } from "../geometry/vector3.ts";

/** Near a quarter turn around Y, the angles around X and Z do the same thing. Only one of them is then used. */
const QUARTER_TURN_SINE = 0.9999999;

/** Rounds to 1/10000. The game does not keep more digits, and this removes the errors of the computations. */
function tidy(value: number): number {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Turns `point` around the vertical line that goes through `centre`. */
export function turnPoint(point: Vector3, centre: Vector3, degrees: number): Vector3 {
  const angle = degrees * DEGREES;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point[0] - centre[0];
  const dz = point[2] - centre[2];
  return [tidy(centre[0] + dx * cos + dz * sin), point[1], tidy(centre[2] - dx * sin + dz * cos)];
}

/** The same angle, from 0 to 360 without 360. */
export function wrapDegrees(degrees: number): number {
  const wrapped = tidy(((degrees % 360) + 360) % 360);
  return wrapped === 360 ? 0 : wrapped;
}

/** The three rows of a matrix. */
type Matrix = readonly [Vector3, Vector3, Vector3];

function multiply(a: Matrix, b: Matrix): Matrix {
  const columns: Matrix = [
    [b[0][0], b[1][0], b[2][0]],
    [b[0][1], b[1][1], b[2][1]],
    [b[0][2], b[1][2], b[2][2]],
  ];
  const rowOf = (row: Vector3): Vector3 => mapVector(row, (_, column) => dotProduct(row, columns[column]));
  return [rowOf(a[0]), rowOf(a[1]), rowOf(a[2])];
}

function aroundX(angle: number): Matrix {
  return [
    [1, 0, 0],
    [0, Math.cos(angle), -Math.sin(angle)],
    [0, Math.sin(angle), Math.cos(angle)],
  ];
}

function aroundY(angle: number): Matrix {
  return [
    [Math.cos(angle), 0, Math.sin(angle)],
    [0, 1, 0],
    [-Math.sin(angle), 0, Math.cos(angle)],
  ];
}

function aroundZ(angle: number): Matrix {
  return [
    [Math.cos(angle), -Math.sin(angle), 0],
    [Math.sin(angle), Math.cos(angle), 0],
    [0, 0, 1],
  ];
}

/** The matrix of the three angles of an object. */
function matrixOf(rotation: Vector3): Matrix {
  const [x, y, z] = mapVector(rotation, (angle) => angle * DEGREES);
  return multiply(aroundZ(z), multiply(aroundY(y), aroundX(x)));
}

/** Turns a point with an object that has these three angles. */
export function rotatePoint(point: Vector3, rotation: Vector3): Vector3 {
  const rows = matrixOf(rotation);
  return mapVector(point, (_, row) => dotProduct(rows[row], point));
}

/** The three angles of an object once it is turned around the vertical. */
export function turnRotation(rotation: Vector3, degrees: number): Vector3 {
  // The object only turns around the vertical, so the angles add up. The result is then exact.
  if (rotation[0] === 0 && rotation[2] === 0) {
    return [0, wrapDegrees(rotation[1] + degrees), 0];
  }
  return mapVector(anglesOf(multiply(aroundY(degrees * DEGREES), matrixOf(rotation))), (angle) => tidy(angle / DEGREES));
}

/** The three angles that give a matrix. */
function anglesOf([rowX, rowY, rowZ]: Matrix): Vector3 {
  const sineOfY = -Math.min(1, Math.max(-1, rowZ[0]));
  const y = Math.asin(sineOfY);
  if (Math.abs(sineOfY) >= QUARTER_TURN_SINE) {
    return [0, y, Math.atan2(-rowX[1], rowY[1])];
  }
  return [Math.atan2(rowZ[1], rowZ[2]), y, Math.atan2(rowY[0], rowX[0])];
}
