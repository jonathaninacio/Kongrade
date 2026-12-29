/**
 * The cards that Kongrade makes itself: its blocks, and the models that the user imported.
 *
 * The window gives each card its icon and its line of text (`renderer/catalogue/builtInCards.ts`).
 */

import { SOLID_EFFECTS } from "../../../core/voxel/solids/solidTypes.ts";
import { BARREL_KEY, BARREL_NAME } from "../blocks/barrel/barrelBlock.ts";
import {
  CUSTOM_RAIN_KEY,
  CUSTOM_RAIN_NAME,
  RECYCLE_VOXEL_KEY,
  RECYCLE_VOXEL_NAME,
  RETURN_CANNON_KEY,
  RETURN_CANNON_NAME,
  TUNNEL_OUT_KEY,
  TUNNEL_OUT_NAME,
  WATER_KEY,
  WATER_NAME,
  WORLD_RESET_KEY,
  WORLD_RESET_NAME,
} from "../blocks/blockKeys.ts";
import { CAMERA_KEY, CAMERA_NAME } from "../blocks/cameras/cameraBlock.ts";
import { DEATH_ZONE_KEY, DEATH_ZONE_NAME, SURVIVE_ZONE_KEY, SURVIVE_ZONE_NAME } from "../blocks/dangerZone.ts";
import { REGION_KEY, REGION_NAME } from "../blocks/region/regionBlock.ts";
import { isReturnCannon } from "../blocks/sublayer/sublayerParts.ts";
import { TRIGGER_AREA_KEY, TRIGGER_AREA_NAME } from "../blocks/triggerArea.ts";
import { voxelSolidCardKey } from "../blocks/voxelSolid.ts";
import type { ImportedModel } from "../document/importedModel.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { SCRIPT_KEY, SCRIPT_NAME } from "../scripts/scriptBlock.ts";
import { offeredModels } from "./models/modelsInMod.ts";

export interface BuiltInCard {
  readonly builtIn: true;
  readonly key: string;
  readonly name: string;
  /** Only the risky mode shows this card. */
  readonly riskyOnly?: true;
  /** The 3D model that the card places. The mod gets its own copy of it. */
  readonly model?: ImportedModel;
}

/** The card of a 3D model of the user. */
export type ModelCard = BuiltInCard & { readonly model: ImportedModel };

/**
 * The cards of "Essentials", in the order that the catalogue shows them. What a sublayer always has, such as its
 * landing and its two cameras, has no card.
 */
export const BUILT_IN_CARDS: readonly BuiltInCard[] = [
  // Only the risky mode changes a map of the game. Such a map needs this tunnel: it is the way to the sublayers of the
  // mods.
  { ...builtInCard(TUNNEL_OUT_KEY, TUNNEL_OUT_NAME), riskyOnly: true },
  builtInCard(RECYCLE_VOXEL_KEY, RECYCLE_VOXEL_NAME),
  builtInCard(CUSTOM_RAIN_KEY, CUSTOM_RAIN_NAME),
  builtInCard(WATER_KEY, WATER_NAME),
  builtInCard(SCRIPT_KEY, SCRIPT_NAME),
  builtInCard(TRIGGER_AREA_KEY, TRIGGER_AREA_NAME),
  builtInCard(DEATH_ZONE_KEY, DEATH_ZONE_NAME),
  builtInCard(SURVIVE_ZONE_KEY, SURVIVE_ZONE_NAME),
  builtInCard(REGION_KEY, REGION_NAME),
  builtInCard(RETURN_CANNON_KEY, RETURN_CANNON_NAME),
  builtInCard(BARREL_KEY, BARREL_NAME),
  builtInCard(CAMERA_KEY, CAMERA_NAME),
  builtInCard(WORLD_RESET_KEY, WORLD_RESET_NAME),
];

/**
 * The cards of "Essentials" that the catalogue shows for this mod. A sublayer always has its tunnel OUT, so it does not
 * need that card. The card of the cannon only shows while the sublayer has no cannon: after the user deleted it.
 */
export function offeredCards<Card extends BuiltInCard>(cards: readonly Card[], document: ModDocument | null, isRiskyMode: boolean): Card[] {
  return cards.filter((card) => (isRiskyMode || card.riskyOnly !== true) && isUseful(document, card));
}

function isUseful(document: ModDocument | null, { key }: BuiltInCard): boolean {
  switch (key) {
    case TUNNEL_OUT_KEY:
      return document?.kind !== "sublayer";
    case RETURN_CANNON_KEY:
      return document?.kind === "sublayer" && !document.placements.some(isReturnCannon);
    default:
      return true;
  }
}

/** The cards of the tools Write, Erase and Dig. */
export const SOLID_CARDS: readonly BuiltInCard[] = SOLID_EFFECTS.map((effect) => builtInCard(
  voxelSolidCardKey(effect),
  effect.charAt(0).toUpperCase() + effect.slice(1),
));

/** The cards of "My models": those of the user, then the models that only the mod has. */
export function modelCardsOf(models: readonly ImportedModel[], document: ModDocument | null): ModelCard[] {
  return offeredModels(models, document).map(({ key, model }) => ({ ...builtInCard(key, model.name), model }));
}

function builtInCard(key: string, name: string): BuiltInCard {
  return { builtIn: true, key, name };
}
