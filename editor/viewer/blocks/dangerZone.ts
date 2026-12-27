/**
 * The Death zone and the Survive zone blocks: two invisible boxes.
 *
 * The player dies when he enters a Death zone, even high above the ground. In a Survive zone, no Death zone kills him.
 * So a tower can have a Death zone around it, and a Survive zone on its stairs.
 *
 * The scale of a block is its size in metres. The export makes both from the same area of the game. The large death
 * zone under a sublayer is not one of these blocks (`sublayer/floorBoxes.ts`).
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../document/modDocument.ts";
import { freeName } from "../document/placementList.ts";
import { middleOfBoxOn, sizeWithin } from "./blockSizes.ts";

export const DEATH_ZONE_KEY = "builtin:DeathZone";
export const DEATH_ZONE_NAME = "Death zone";
export const SURVIVE_ZONE_KEY = "builtin:SurviveZone";
export const SURVIVE_ZONE_NAME = "Survive zone";

/** Their colours in the 3D view, and the one of the invisible wall (`docs/DESIGN.md`). */
export const DEATH_ZONE_COLOR = "#e5322d";
export const SURVIVE_ZONE_COLOR = "#2fa35a";
export const WORLD_WALL_COLOR = "#6b7280";

/** The smallest and the largest side of a zone, in metres. The largest zone of the game is 20 km wide. */
export const DANGER_ZONE_SIZE_LIMITS = [1, 20000] as const;
/** The size of a new zone, in metres. */
const NEW_SIZE: Vector3 = [20, 8, 20];
const NEW_BELOW = 1;

/** The area of the game that the export copies. Its side is 10 m when its scale is 1. */
export const DEATH_AREA_MODEL = { map: "RaceLevelStage", list: "AreaList", id: "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7", metres: 10 } as const;
/**
 * What the copy changes to make a Survive zone. The game makes its own ones in the same way. The high priority makes it
 * win over any Death zone.
 */
export const SURVIVE_CHANGES = { IsIgnoreArea: { $bool: true }, Priority: { $i32: 1000 } } as const;

export function isDeathZone({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === DEATH_ZONE_KEY;
}

export function isSurviveZone({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === SURVIVE_ZONE_KEY;
}

export function isDangerZone(placement: Pick<ModPlacement, "assetKey">): boolean {
  return isDeathZone(placement) || isSurviveZone(placement);
}

/** The Id of the area in the game is made from this. */
export function dangerZoneSeed({ id }: Pick<ModPlacement, "id">): string {
  return `${id}/danger-zone`;
}

export function dangerZoneSize(size: Vector3): Vector3 {
  return sizeWithin(size, DANGER_ZONE_SIZE_LIMITS);
}

/** `at` is the point where the user clicked. */
export function newDangerZone(
  { placements }: Pick<ModDocument, "placements">,
  key: typeof DEATH_ZONE_KEY | typeof SURVIVE_ZONE_KEY,
  at: Vector3,
): NewPlacement {
  const label = freeName(key === DEATH_ZONE_KEY ? DEATH_ZONE_NAME : SURVIVE_ZONE_NAME, placements);
  return { assetKey: key, label, position: middleOfBoxOn(at, NEW_SIZE, NEW_BELOW), rotation: [0, 0, 0], scale: NEW_SIZE };
}
