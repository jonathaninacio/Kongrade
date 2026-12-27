/**
 * The real flight of the player from a barrel. It can be different from the shot that the user chose.
 *
 * A barrel without a base turns to its landing by itself, so the flight is the shot. A barrel with a base leans to its
 * landing and shoots straight. The game only does it well when the barrel leans 45 degrees at most: when it leans more,
 * the player hits the ground. So a landing that is too low is raised.
 */

import { LAGOON_CANNON } from "../../../../core/bnzon/cannonRecipe.ts";
import { dataNumber } from "../../../../core/formats/numbers.ts";
import { DEGREES } from "../../../../core/geometry/angles.ts";
import { stepBetween, type Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModPlacement } from "../../document/modDocument.ts";
import { barrelOf } from "./barrelShot.ts";
import { FLAT_ARC_HEIGHT, type ShotLine } from "./shotLine.ts";

export interface BarrelFlight extends ShotLine {
  readonly from: Vector3;
  /** How much the barrel leans, in degrees from the vertical. */
  readonly lean: number;
}

/** A barrel is this far above the bottom of its base, in metres. The place of the element is the bottom of the base. */
export const BARREL_ABOVE_BASE = LAGOON_CANNON.barrelAbove;
/** The most that a barrel with a base can lean, in degrees. */
export const BASE_LEAN_LIMIT = 45;
/** A barrel with a base shoots at least this high above itself, in metres. */
const LOWEST_RISE = 5;
/** A landing that is only this much too low stays where it is, in metres. */
const LOW_LANDING_SLACK = 0.05;

type Barrel = Pick<ModPlacement, "position" | "barrel">;

export function flightOf(barrel: Barrel): BarrelFlight {
  const { landing, arcHeight, straight, alone } = barrelOf(barrel);
  if (alone === true) {
    return { from: barrel.position, landing, arcHeight, straight, lean: 0 };
  }
  const [x, y, z] = barrel.position;
  const from: Vector3 = [x, dataNumber(y + BARREL_ABOVE_BASE), z];
  const [stepX, , stepZ] = stepBetween(from, landing);
  const along = Math.hypot(stepX, stepZ);
  const lowest = dataNumber(from[1] + lowestRise(along));
  const height = landing[1] >= lowest - LOW_LANDING_SLACK ? landing[1] : lowest;
  return { from, landing: [landing[0], height, landing[2]], arcHeight: FLAT_ARC_HEIGHT, straight: true, lean: Math.atan2(along, height - from[1]) / DEGREES };
}

/** How high above itself a barrel with a base must shoot. `along` is the distance along the ground. */
function lowestRise(along: number): number {
  return Math.max(LOWEST_RISE, along / Math.tan(BASE_LEAN_LIMIT * DEGREES));
}

/** True when the player lands exactly on this point. A barrel with a base cannot do it when the point is too low. */
export function shootsRightAt(barrel: Barrel, point: Vector3): boolean {
  return flightOf({ position: barrel.position, barrel: { ...barrelOf(barrel), landing: point } }).landing[1] === point[1];
}

/** How far the landing is along the ground, and how much higher than the element. A negative number means lower. */
export function barrelReach(barrel: Barrel): { readonly distance: number; readonly rise: number } {
  const [x, y, z] = stepBetween(barrel.position, flightOf(barrel).landing);
  return { distance: Math.hypot(x, z), rise: y };
}
