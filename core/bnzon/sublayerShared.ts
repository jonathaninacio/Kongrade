/**
 * What the editor and the patcher both know of a sublayer: the usual size of its death zone and of its invisible wall,
 * the fog zone of the game, and the names of the layers.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import { AXIS_INDEXES, type Vector3 } from "../geometry/vector3.ts";


/** The death zone of a sublayer, in metres. Its top is this far under the ring of the exit. */
export const DEATH_ZONE_BELOW_EXIT = 50;
export const DEATH_ZONE_HEIGHT = 50;
export const DEATH_ZONE_WIDTH = 2500;

/** The death zone of a sublayer whose exit is at `exit`. */
export function sublayerDeathZone(exit: Vector3): { readonly center: Vector3; readonly size: Vector3 } {
  return {
    center: [exit[0], exit[1] - DEATH_ZONE_BELOW_EXIT - DEATH_ZONE_HEIGHT / 2, exit[2]],
    size: [DEATH_ZONE_WIDTH, DEATH_ZONE_HEIGHT, DEATH_ZONE_WIDTH],
  };
}

/**
 * The usual size of the invisible wall, in metres. It is this wide around the exit, and goes this far above the higher
 * tunnel.
 */
const WORLD_WALL_WIDTH = DEATH_ZONE_WIDTH;
const WORLD_WALL_ABOVE = 100;
/** The wall stays this far from what the sublayer holds, in metres. A large piece of ground is not as long. */
const WORLD_WALL_MARGIN = 300;

/**
 * The usual invisible wall of a sublayer. It is as wide as the death zone, and goes from inside this zone to above both
 * tunnels. It also holds each of `places`, because an old sublayer can already have elements farther.
 */
export function sublayerWorldWall(arrival: Vector3, exit: Vector3, places: readonly Vector3[] = []): { readonly center: Vector3; readonly size: Vector3 } {
  const half = WORLD_WALL_WIDTH / 2;
  const low: [number, number, number] = [exit[0] - half, sublayerDeathZone(exit).center[1], exit[2] - half];
  const high: [number, number, number] = [exit[0] + half, Math.max(arrival[1], exit[1]) + WORLD_WALL_ABOVE, exit[2] + half];
  for (const place of places) {
    for (const axis of AXIS_INDEXES) {
      // The wall never goes under the death zone, because nobody can be there.
      low[axis] = axis === 1 ? low[axis] : Math.min(low[axis], place[axis] - WORLD_WALL_MARGIN);
      high[axis] = Math.max(high[axis], place[axis] + WORLD_WALL_MARGIN);
    }
  }
  return {
    center: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2],
    size: [high[0] - low[0], high[1] - low[1], high[2] - low[2]],
  };
}

/**
 * The area of the game that a World mood block copies to take away the height fog. It comes from the Lagoon, and has no
 * link.
 */
export const FOG_ZONE = { map: "LakeLevelStage", list: "AreaList", id: "51333239-b0e7-4fc2-907f-4f5729b4e971" } as const;
/**
 * The game takes the fog away in a ball inside the box of the zone, so the corners of the box keep their fog. The zone
 * is made larger by this number, and the ball then holds the whole box. It can be wide, because the levels are above
 * one another and nothing is beside them.
 */
export const FOG_BALL_HEIGHT = 1.2;
export const FOG_BALL_WIDTH = Math.sqrt(2 / (1 - 1 / FOG_BALL_HEIGHT ** 2));

/** The names of the layers in a patch, without spaces around them. Undefined when no layer has a name. */
export function sublayerNamesOf(details: { readonly layerCount: number; readonly sublayerNames: readonly string[] }): string[] | undefined {
  const names = details.sublayerNames.slice(0, details.layerCount).map((name) => name.trim());
  return names.some((name) => name !== "") ? names : undefined;
}
