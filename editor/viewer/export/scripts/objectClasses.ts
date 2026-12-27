/**
 * What the objects of the game can do in a script, by their class.
 *
 * These lists come from the maps of the game: they say in which ways the game itself uses each class.
 */

import type { ScriptTargetKind } from "./scriptTarget.ts";

/**
 * The enemies that the game waits for the end of. The bosses are not here: each one has a map of its own. Marksman is
 * not here either, because DK cannot beat it.
 */
const ENEMIES: ReadonlySet<string> = new Set([
  "BattanWall", "Chaser", "Dangoro", "Debrischan", "Gororo", "Gush", "Hikariski", "Hopper", "Kaboom", "Kageski", "Klaptrap",
  "Landmine", "MiniShio", "Pettan", "RockBee", "Togemole", "Ueyowaida", "Zain", "ZainCart",
]);

/**
 * The enemies that the game brings with a switch. The others do not hide well before they come: the rock of a Hopper,
 * for example, stays in sight.
 */
const BROUGHT_ENEMIES: ReadonlySet<string> = new Set(["BattanWall", "Gororo", "Kaboom", "Klaptrap", "Pettan", "RockBee", "Zain"]);

/** The enemies that come back some time after they are beaten. */
const RETURNING_ENEMIES: ReadonlySet<string> = new Set([
  "BattanWall", "Dangoro", "Debrischan", "Gororo", "Gush", "Hikariski", "Hopper", "Kaboom", "Kageski", "Pettan", "RockBee", "Togemole", "Zain",
]);

/**
 * The objects that break and then turn a switch on. The crates and the barrels that DK throws are not here: they never
 * turn a switch on.
 */
const BREAKABLES: ReadonlySet<string> = new Set(["BlowBreakMapParts", "BreakMapParts", "CoverMapParts", "FruitObj", "LightShaftCover", "VoidPillar"]);

export function kindOfClass(className: string): Extract<ScriptTargetKind, "enemy" | "placedEnemy" | "breakable" | "copy"> {
  if (ENEMIES.has(className)) {
    return BROUGHT_ENEMIES.has(className) ? "enemy" : "placedEnemy";
  }
  return BREAKABLES.has(className) ? "breakable" : "copy";
}

/** Whether an enemy comes back once beaten, unless it is told not to. */
export function comesBackOnceBeaten(className: string): boolean {
  return RETURNING_ENEMIES.has(className);
}
