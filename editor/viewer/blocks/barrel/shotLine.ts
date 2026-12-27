/**
 * The line that the player follows from a barrel to its landing. The 3D view draws it.
 *
 * The game has two kinds of shots. In a straight shot, the player goes straight to the landing. In an arc, he first
 * goes up along a curve. The top of the curve is almost above the landing. Then he goes down in a straight line.
 *
 * When the landing is farther below the barrel than the arc is high, the player goes straight.
 */

import { stepBetween, type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import type { BarrelShot } from "./barrelShot.ts";

export type ShotLine = Pick<BarrelShot, "landing" | "arcHeight" | "straight">;

/** The arc that the export writes for a straight shot, in metres. The game does not use it. */
export const FLAT_ARC_HEIGHT = 5;

/** Where the top of the arc is: at 94 % of the way. This was read on a picture of the game, not measured. */
export const ARC_TOP_ALONG = 0.94;

/** The part of the points of an arc that are after its top. */
const POINTS_AFTER_TOP = 1 / 8;

/** What the game needs for a shot: the height of its arc, and if it is a straight one. */
export function gameShotOf({ straight, arcHeight }: ShotLine): { readonly arcHeight: number; readonly direct: boolean } {
  return { arcHeight: straight ? FLAT_ARC_HEIGHT : arcHeight, direct: straight };
}

/** An arc that climbs less than this, in metres, is a straight line. */
const FLATTEST_ARC = 1e-6;

/** The height of the top of the arc. Null when the player goes straight. */
function arcTopOf([, fromHeight]: Vector3, shot: ShotLine): number | null {
  const [, toHeight] = shot.landing;
  const top = Math.max(fromHeight, toHeight) + Math.max(0, shot.arcHeight);
  const isCurved = !shot.straight && 2 * top - fromHeight - toHeight > FLATTEST_ARC && fromHeight - toHeight <= shot.arcHeight;
  return isCurved ? top : null;
}

/** True when the player follows a curve. The two kinds of lines have different colours. */
export function isCurvedShot(from: Vector3, shot: ShotLine): boolean {
  return arcTopOf(from, shot) !== null;
}

/** Enough steps for a line that looks curved. */
const SHOT_STEPS = 48;

/** The points of the line, from the barrel to the landing. There are `count` + 1 of them. */
export function shotPoints(from: Vector3, shot: ShotLine, count = SHOT_STEPS): Vector3[] {
  const top = arcTopOf(from, shot);
  const inside = Array.from({ length: count - 1 }, (_, index) =>
    (top === null ? straightPoint(from, shot.landing, (index + 1) / count) : arcPoint(from, shot.landing, top, index + 1, count)));
  return [from, ...inside, shot.landing];
}

/** `share` goes from 0 at the barrel to 1 at the landing. */
function straightPoint(from: Vector3, to: Vector3, share: number): Vector3 {
  return vectorFrom((axis) => from[axis] + (to[axis] - from[axis]) * share);
}

function arcPoint(from: Vector3, to: Vector3, top: number, step: number, count: number): Vector3 {
  const downSteps = Math.max(1, Math.round(count * POINTS_AFTER_TOP));
  const upSteps = count - downSteps;
  const climbed = Math.min(1, step / upSteps);
  const dropped = Math.max(0, step - upSteps) / downSteps;
  const [x, , z] = straightPoint(from, to, ARC_TOP_ALONG * climbed + (1 - ARC_TOP_ALONG) * dropped);
  const height = dropped > 0 ? top + (to[1] - top) * dropped : top - (top - from[1]) * (1 - climbed) ** 2;
  return [x, height, z];
}

/** Where the window writes the distance: the top of an arc, or the middle of a straight line. */
export function shotTop(from: Vector3, shot: ShotLine): Vector3 {
  const top = arcTopOf(from, shot);
  if (top === null) {
    return straightPoint(from, shot.landing, 0.5);
  }
  const [x, , z] = straightPoint(from, shot.landing, ARC_TOP_ALONG);
  return [x, top, z];
}

/**
 * The distance that the window writes on a shot, in metres. It is along the ground, or the height of a shot that goes
 * straight up or down.
 */
export function shotLength(from: Vector3, landing: Vector3): number {
  const [x, y, z] = stepBetween(from, landing);
  const along = Math.hypot(x, z);
  return along < 1 ? Math.abs(y) : along;
}
