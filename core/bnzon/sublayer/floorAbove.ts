/**
 * The floor above a sublayer, and what the sublayer needs to know about it.
 */

import type { BnzonPatch, PatchTunnel } from "../patchTypes.ts";
import { RHINODROME_EXIT_BOTTOM, TUNNEL_RECIPE_STAGE } from "../tunnels/exitTunnel.ts";
import type { FogZone } from "./fogZones.ts";
import { WORLD_BORDER } from "./worldLimits.ts";

/** The floor of the Rhinodrome on the map (its "Floor"). Its sublayers are 1101, 1102 and so on. */
export const RHINODROME_FLOOR = 1100;
/** The index of the floor of the Rhinodrome (its "FloorIdx"). Its sublayers are 2, 3 and so on. */
const RHINODROME_FLOOR_INDEX = 1;

/** What a sublayer needs to know of the floor above it. */
export interface FloorAbove {
  readonly map: string;
  readonly scenario: number;
  readonly scenarios: readonly number[];
  /** The number of the floor on the map. */
  readonly floor: number;
  /** Its rank from the top of the level. The game calls it "FloorIdx", in the floor area. */
  readonly floorIndex: number;
  readonly exit: PatchTunnel;
  /** The height where the tube of the exit ends. */
  readonly bottom: number;
  /** The width of the border of the world, as a stretch. The floors above have already made it larger. */
  readonly worldBorder: number;
  /** The zones without height fog of the floors above, at their place in the map. */
  readonly fogZones: readonly FogZone[];
}

/**
 * "No stack": no sublayer can go under this mod. It is a risky mod without a tunnel OUT, and this tunnel is the only
 * way to the sublayers.
 */
export function isNoStack(patch: BnzonPatch): boolean {
  return patch.kind === "map" && patch.risky && patch.tunnels.exit === null;
}

/**
 * The floor that a patch makes in a level of the game. A sublayer can go under it. Null: the patch has no exit tunnel.
 */
export function floorAboveOf(patch: BnzonPatch): FloorAbove | null {
  const { exit } = patch.tunnels;
  if (patch.kind !== "map" || exit === null || patch.map !== TUNNEL_RECIPE_STAGE) {
    return null;
  }
  return {
    map: patch.map,
    scenario: patch.scenario,
    scenarios: patch.scenarios,
    floor: RHINODROME_FLOOR,
    floorIndex: RHINODROME_FLOOR_INDEX,
    exit,
    bottom: RHINODROME_EXIT_BOTTOM,
    worldBorder: WORLD_BORDER.scale,
    fogZones: [],
  };
}
