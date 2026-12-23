/**
 * What the editor shares with the placing of sublayers (core/bnzon/placeSublayer.ts) without its code: the size and
 * place of a sublayer's death zone and invisible wall by default, the game's fog zone, and the layers' names a patch writes. No Node module here: Create's window reads it.
 */

import type { Vector3 } from "../voxel/voxelGrid.ts";

/** A sublayer's death zone: how far under the top of its exit's ring it starts, how high and how wide it is (metres). */
export const DEATH_ZONE_BELOW_EXIT = 50;
export const DEATH_ZONE_HEIGHT = 50;
export const DEATH_ZONE_WIDTH = 2500;

/** A sublayer's death zone, for an exit ring at `exit`: its centre and its size (metres). */
export function sublayerDeathZone(exit: Vector3): { readonly center: Vector3; readonly size: Vector3 } {
  return {
    center: [exit[0], exit[1] - DEATH_ZONE_BELOW_EXIT - DEATH_ZONE_HEIGHT / 2, exit[2]],
    size: [DEATH_ZONE_WIDTH, DEATH_ZONE_HEIGHT, DEATH_ZONE_WIDTH],
  };
}

/** How far around the exit a sublayer's invisible wall stands by default, and how far above its higher tunnel it goes (metres). */
export const WORLD_WALL_WIDTH = DEATH_ZONE_WIDTH;
export const WORLD_WALL_ABOVE = 100;
/** How far beyond what the sublayer already holds it stays (metres): more than a big piece is long. */
export const WORLD_WALL_MARGIN = 300;

/**
 * A sublayer's invisible wall by default: as wide as its death zone, from inside it to above both tunnels; and beyond
 * every one of `places` (what a sublayer made before the walls were set by hand already holds).
 */
export function sublayerWorldWall(arrival: Vector3, exit: Vector3, places: readonly Vector3[] = []): { readonly center: Vector3; readonly size: Vector3 } {
  const half = WORLD_WALL_WIDTH / 2;
  const low: [number, number, number] = [exit[0] - half, sublayerDeathZone(exit).center[1], exit[2] - half];
  const high: [number, number, number] = [exit[0] + half, Math.max(arrival[1], exit[1]) + WORLD_WALL_ABOVE, exit[2] + half];
  for (const place of places) {
    for (const axis of [0, 1, 2] as const) {
      // Never lower than the death zone: what is under it cannot be reached.
      low[axis] = axis === 1 ? low[axis] : Math.min(low[axis], place[axis] - WORLD_WALL_MARGIN);
      high[axis] = Math.max(high[axis], place[axis] + WORLD_WALL_MARGIN);
    }
  }
  return {
    center: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2],
    size: [high[0] - low[0], high[1] - low[1], high[2] - low[2]],
  };
}

/** The game's area a World mood block copies against the height fog: a "YFogInvalidArea" of the Lagoon, without links. */
export const FOG_ZONE = { map: "LakeLevelStage", id: "51333239-b0e7-4fc2-907f-4f5729b4e971" } as const;
/**
 * The game takes the fog away in a ball that fills its zone's box, not in the box (seen in game: the fog's edge was a curve on the ground): the box's corners kept the fog. The zone written is the
 * ball around the box, this much larger. Wide rather than high: the levels are above one another, nothing is beside them.
 */
export const FOG_BALL_HEIGHT = 1.2;
export const FOG_BALL_WIDTH = Math.sqrt(2 / (1 - 1 / FOG_BALL_HEIGHT ** 2));

/** The names a patch writes ("sublayerNames"): the first `layerCount`, trimmed; undefined when none is given. */
export function sublayerNamesOf(details: { readonly layerCount: number; readonly sublayerNames: readonly string[] }): string[] | undefined {
  const names = details.sublayerNames.slice(0, details.layerCount).map((name) => name.trim());
  return names.some((name) => name !== "") ? names : undefined;
}
