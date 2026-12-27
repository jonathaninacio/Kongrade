/**
 * Reads back how an element is placed, from the change of frame that its placement makes (`affine.ts`).
 *
 * The same turn can be written in several ways: 120 degrees around Y is also 180 around X, 60 around Y and 180 around
 * Z. The user wants to find the numbers that he typed, so `nearestTurn` chooses the way that looks the most like them.
 */

import type { Affine, Placement } from "./affine.ts";
import { DEGREES } from "./angles.ts";
import { mapVector, type Vector3 } from "./vector3.ts";

/**
 * When the sine of the turn around Y is higher than this, the element stands upright. X and Z then turn around the same
 * line.
 */
const UPRIGHT_SINE = 0.9999999;
const UPRIGHT_ANGLE = Math.asin(UPRIGHT_SINE) / DEGREES;
/** The calculations leave numbers smaller than this instead of 0, in degrees. */
const NOISE = 1e-9;

/**
 * An element cannot be slanted, but a change of frame can be: it happens when an element is turned inside another one
 * that is stretched on one side only. The answer is then the nearest turn and the nearest size.
 */
export function placementOf([xx, yx, zx, x, xy, yy, zy, y, xz, yz, zz, z]: Affine): Placement {
  const size: Vector3 = [Math.hypot(xx, xy, xz), Math.hypot(yx, yy, yz), Math.hypot(zx, zy, zz)];
  // An element that is turned inside out has a negative size. It could be on any side: it is on X.
  const isInsideOut = xx * (yy * zz - yz * zy) - yx * (xy * zz - xz * zy) + zx * (xy * yz - xz * yy) < 0;
  const scale: Vector3 = [isInsideOut ? -size[0] : size[0], size[1], size[2]];
  const [width, height, depth] = mapVector(scale, (side) => side || 1);
  const sine = Math.max(-1, Math.min(1, -xz / width));
  const isUpright = Math.abs(sine) >= UPRIGHT_SINE;
  // Upright, only the sum of the turns around X and Z is known. All of it is on X.
  const aroundX = isUpright ? Math.atan2(-zy / depth, yy / height) : Math.atan2(yz / height, zz / depth);
  const aroundZ = isUpright ? 0 : Math.atan2(xy / width, xx / width);
  const angles: Vector3 = [aroundX, Math.asin(sine), aroundZ];
  return { position: [x, y, z], rotation: mapVector(angles, (angle) => withoutNoise(angle / DEGREES)), scale };
}

function withoutNoise(angle: number): number {
  return Math.abs(angle) < NOISE ? 0 : angle;
}

/** The same turn, written in the way that is the nearest to `wanted`. `turn` comes from `placementOf`. */
export function nearestTurn(turn: Vector3, wanted: Vector3): Vector3 {
  const [x, y, z] = turn;
  const otherWay: Vector3 = [halfTurnAngle(x + 180), halfTurnAngle(180 - y), halfTurnAngle(z + 180)];
  const uprightWay: Vector3 = [halfTurnAngle(x + Math.sign(y) * wanted[2]), y, wanted[2]];
  const ways = Math.abs(y) < UPRIGHT_ANGLE ? [turn, otherWay] : [turn, otherWay, uprightWay];
  return ways.reduce((best, way) => (betweenTurns(way, wanted) < betweenTurns(best, wanted) ? way : best));
}

function betweenTurns(first: Vector3, second: Vector3): number {
  return mapVector(first, (angle, axis) => Math.abs(halfTurnAngle(angle - second[axis]))).reduce((sum, angle) => sum + angle, 0);
}

/** The same angle, above -180 and up to 180 degrees. */
function halfTurnAngle(angle: number): number {
  const turned = ((angle % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
}
