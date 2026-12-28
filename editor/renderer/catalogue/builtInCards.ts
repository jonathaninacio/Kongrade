/**
 * The cards that the editor itself brings to the catalogue, and what every card has in common.
 */

import { SOLID_EFFECTS, type SolidEffect } from "../../../core/voxel/solids/solidTypes.ts";
import type { IconName } from "../../../ui/icons.ts";
import { BARREL_KEY } from "../../viewer/blocks/barrel/barrelBlock.ts";
import {
  CUSTOM_RAIN_KEY,
  FLOOR_BOX_KEYS,
  INTRO_CAMERA_KEY,
  RECYCLE_VOXEL_KEY,
  RETURN_CAMERA_KEY,
  RETURN_CANNON_KEY,
  TUNNEL_OUT_KEY,
  WATER_KEY,
  WORLD_RESET_KEY,
} from "../../viewer/blocks/blockKeys.ts";
import { CAMERA_KEY } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { DEATH_ZONE_KEY, SURVIVE_ZONE_KEY } from "../../viewer/blocks/dangerZone.ts";
import { REGION_KEY } from "../../viewer/blocks/region/regionBlock.ts";
import { TRIGGER_AREA_KEY } from "../../viewer/blocks/triggerArea.ts";
import { voxelSolidCardKey } from "../../viewer/blocks/voxelSolid.ts";
import { BUILT_IN_CARDS, type BuiltInCard, type ModelCard, SOLID_CARDS } from "../../viewer/catalogue/blockCards.ts";
import type { Build } from "../../viewer/catalogue/builds/build.ts";
import type { CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import { SCRIPT_KEY } from "../../viewer/scripts/scriptBlock.ts";
import { text } from "../strings.ts";

/** A card that is not captured from a map: a block of the editor, or a 3D model of the user. */
export interface BuiltInAsset extends BuiltInCard, CardLook {
  /** The line under its name. Without it, the card says "Built in". */
  readonly origin?: string;
}

/** The card of a 3D model of the user. */
export type ModelAsset = ModelCard & BuiltInAsset;

interface CardLook {
  /** What the block does. */
  readonly detail: string;
  readonly iconName: IconName;
}

/** What a card places in Create: an element captured from a map, a build of the user, or a block of the editor. */
export type Placeable = CatalogueAsset | Build | BuiltInAsset;

const words = text.builtIns;

const LOOKS: Readonly<Record<string, CardLook>> = {
  [TUNNEL_OUT_KEY]: { detail: words.tunnelOut, iconName: "tunnelOut" },
  [RECYCLE_VOXEL_KEY]: { detail: words.recycleVoxel, iconName: "recycleVoxel" },
  [CUSTOM_RAIN_KEY]: { detail: words.customRain, iconName: "rain" },
  [WATER_KEY]: { detail: words.water, iconName: "wet" },
  [SCRIPT_KEY]: { detail: words.script, iconName: "action" },
  [REGION_KEY]: { detail: words.region, iconName: "region" },
  [TRIGGER_AREA_KEY]: { detail: words.triggerArea, iconName: "area" },
  [DEATH_ZONE_KEY]: { detail: words.deathZone, iconName: "area" },
  [SURVIVE_ZONE_KEY]: { detail: words.surviveZone, iconName: "area" },
  [RETURN_CANNON_KEY]: { detail: words.returnCannon, iconName: "export" },
  [BARREL_KEY]: { detail: words.barrel, iconName: "barrel" },
  [CAMERA_KEY]: { detail: words.camera, iconName: "camera" },
  [WORLD_RESET_KEY]: { detail: words.worldReset, iconName: "sky" },
  [FLOOR_BOX_KEYS.floorArea]: { detail: words.floorArea, iconName: "sublayers" },
  [FLOOR_BOX_KEYS.mapBorder]: { detail: words.mapBorder, iconName: "area" },
  [FLOOR_BOX_KEYS.landing]: { detail: words.landing, iconName: "boxes" },
  [INTRO_CAMERA_KEY]: { detail: words.introCamera, iconName: "camera" },
  [RETURN_CAMERA_KEY]: { detail: words.returnCamera, iconName: "camera" },
};

const SOLID_ICONS: Readonly<Record<SolidEffect, IconName>> = { write: "add", erase: "trash", dig: "dig" };

/** The looks of the blocks Write, Erase and Dig. */
const SOLID_LOOKS: Readonly<Record<string, CardLook>> = Object.fromEntries(
  SOLID_EFFECTS.map((effect) => [voxelSolidCardKey(effect), { detail: words.solid[effect], iconName: SOLID_ICONS[effect] }]),
);

/** The cards of the category "Essentials". */
export const BUILT_IN_ASSETS: readonly BuiltInAsset[] = BUILT_IN_CARDS.map((card) => withLook(card, LOOKS));

/** The blocks Write, Erase and Dig. They are placed with the tools W, E and D, and have no card in the catalogue. */
export const SOLID_TOOL_ASSETS: readonly BuiltInAsset[] = SOLID_CARDS.map((card) => withLook(card, SOLID_LOOKS));

function withLook(card: BuiltInCard, looks: Readonly<Record<string, CardLook>>): BuiltInAsset {
  const look = looks[card.key];
  if (look === undefined) {
    throw new Error(`The card "${card.key}" has no icon.`);
  }
  return { ...card, ...look };
}

export function isBuiltIn(item: Placeable): item is BuiltInAsset {
  return "builtIn" in item;
}
