/**
 * The Water block: a box of water to swim in, and the surface that the player sees on top of it.
 *
 * The place of the block is the middle of the box. The water is always flat, so the user can only turn it around the
 * vertical.
 */

import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../document/modDocument.ts";
import { withPlacementChanged } from "../document/placementList.ts";
import { WATER_KEY, WATER_NAME } from "./blockKeys.ts";

/** What the water does to the player. */
export const WATER_TYPES = ["normal", "poison", "icy"] as const;
export type WaterType = (typeof WATER_TYPES)[number];

/** The surfaces of the game that a block can have. The export knows where each one is (`export/waterOperations.ts`). */
export const WATER_LOOKS = ["melt", "iceTutorial", "iceTrial", "lake", "forestPoison"] as const;
export type WaterLook = (typeof WATER_LOOKS)[number];

export type Water = {
  readonly type: WaterType;
  readonly look: WaterLook;
};

const DEFAULT_WATER: Water = { type: "normal", look: "melt" };

/** The size of a new block, in tens of metres. */
const NEW_SCALE: Vector3 = [3, 1, 3];

export function isWaterBlock({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === WATER_KEY;
}

export function waterOf({ water = DEFAULT_WATER }: Pick<ModPlacement, "water">): Water {
  return water;
}

/** The surface of the water is at the point where the user clicked. */
export function newWaterBlock([x, y, z]: Vector3): NewPlacement {
  return { assetKey: WATER_KEY, label: WATER_NAME, position: [x, y - (AREA_METRES / 2) * NEW_SCALE[1], z], rotation: [0, 0, 0], scale: NEW_SCALE };
}

export function withWater(document: ModDocument, id: string, water: Water): ModDocument {
  return withPlacementChanged(document, id, (placement) => (isWaterBlock(placement) ? { ...placement, water } : placement));
}
