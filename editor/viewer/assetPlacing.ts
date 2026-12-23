/**
 * What a card of Create's catalogue places, and where: the same for the editor's window (a click or a drop in the view,
 * editor/renderer/viewer.ts `placeAsset`) and for an AI driving the editor (editor/ai/editorCommands.ts), so that the AI
 * can do only what the window lets the user do (no super power for the AI).
 */

import type { AssetPicture, CatalogueAsset } from "./assetCatalogue.ts";
import { withBuildPlaced, type Build } from "./myBuilds.ts";
import {
  CUSTOM_RAIN_KEY,
  CUSTOM_RAIN_NAME,
  FLOOR_BOX_KEYS,
  FLOOR_BOX_LABELS,
  hasExitTunnel,
  INTRO_CAMERA_KEY,
  INTRO_CAMERA_LABEL,
  RETURN_CAMERA_KEY,
  RETURN_CAMERA_LABEL,
  isModelPlacement,
  modelKey,
  modelsOf,
  newCustomRain,
  newWaterBlock,
  WATER_KEY,
  WATER_NAME,
  newRecyclePair,
  newTunnelPlacement,
  newVoxelSolid,
  RECYCLE_VOXEL_KEY,
  RECYCLE_VOXEL_NAME,
  RETURN_CANNON_KEY,
  RETURN_CANNON_NAME,
  SUBLAYER_BLOCK_KEYS,
  TUNNEL_IN_KEY,
  TUNNEL_OUT_KEY,
  TUNNEL_OUT_NAME,
  voxelSolidCardKey,
  voxelSolidOfCard,
  withModAsset,
  withPlacement,
  withSublayerBlock,
  WORLD_RESET_KEY,
  WORLD_RESET_NAME,
  type BlockRefusal,
  type ModDocument,
  type Vec3,
} from "./modDocument.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY, SCRIPT_NAME } from "./scriptBlock.ts";
import { newRegionPlacement, REGION_KEY, REGION_NAME } from "./regionBlock.ts";
import { DEATH_ZONE_KEY, DEATH_ZONE_NAME, newDangerZone, SURVIVE_ZONE_KEY, SURVIVE_ZONE_NAME } from "./dangerZone.ts";
import { newTriggerArea, TRIGGER_AREA_KEY, TRIGGER_AREA_NAME } from "./triggerArea.ts";
import { BARREL_KEY, BARREL_NAME, newBarrel, nextBarrelName } from "./barrelBlock.ts";
import { CAMERA_KEY, CAMERA_NAME, newCamera } from "./cameraBlock.ts";
import { SOLID_EFFECTS } from "../../core/voxel/solids.ts";

/** What the editor makes itself (the catalogue's "Essentials", the W / E / D tools, the mod's imported models). */
export interface BuiltInCard {
  readonly builtIn: true;
  readonly key: string;
  readonly name: string;
  /** Shown only in the risky mode (Parameters, About). */
  readonly riskyOnly?: true;
}

/** The catalogue's "Essentials", in their order (editor/renderer/cataloguePanel.ts gives each its line and icon). */
export const BUILT_IN_CARDS: readonly BuiltInCard[] = [
  // A game layer has no tunnel IN, one tunnel OUT at most: the way to the custom sublayers.
  { builtIn: true, key: TUNNEL_OUT_KEY, name: TUNNEL_OUT_NAME, riskyOnly: true },
  { builtIn: true, key: RECYCLE_VOXEL_KEY, name: RECYCLE_VOXEL_NAME },
  { builtIn: true, key: CUSTOM_RAIN_KEY, name: CUSTOM_RAIN_NAME },
  { builtIn: true, key: WATER_KEY, name: WATER_NAME },
  { builtIn: true, key: SCRIPT_KEY, name: SCRIPT_NAME },
  // An invisible box a script can start from, once DK enters it (editor/viewer/triggerArea.ts).
  { builtIn: true, key: TRIGGER_AREA_KEY, name: TRIGGER_AREA_NAME },
  // An invisible box that kills DK, and one where nothing kills him so (editor/viewer/dangerZone.ts).
  { builtIn: true, key: DEATH_ZONE_KEY, name: DEATH_ZONE_NAME },
  { builtIn: true, key: SURVIVE_ZONE_KEY, name: SURVIVE_ZONE_NAME },
  // A named place of the map, for the person building it and their AI; never exported (editor/viewer/regionBlock.ts).
  { builtIn: true, key: REGION_KEY, name: REGION_NAME },
  // A new sublayer's blocks, to put one back if it was deleted by accident (modDocument.ts `withSublayerBlock`).
  { builtIn: true, key: RETURN_CANNON_KEY, name: RETURN_CANNON_NAME },
  // A barrel that shoots DK to a landing point its author places (editor/viewer/barrelBlock.ts).
  { builtIn: true, key: BARREL_KEY, name: BARREL_NAME },
  // A view a script or a conversation shows (editor/viewer/cameraBlock.ts): placed on what it looks at.
  { builtIn: true, key: CAMERA_KEY, name: CAMERA_NAME },
  { builtIn: true, key: WORLD_RESET_KEY, name: WORLD_RESET_NAME },
  { builtIn: true, key: FLOOR_BOX_KEYS.floorArea, name: FLOOR_BOX_LABELS.floorArea },
  { builtIn: true, key: FLOOR_BOX_KEYS.mapBorder, name: FLOOR_BOX_LABELS.mapBorder },
  { builtIn: true, key: FLOOR_BOX_KEYS.landing, name: FLOOR_BOX_LABELS.landing },
  { builtIn: true, key: INTRO_CAMERA_KEY, name: INTRO_CAMERA_LABEL },
  { builtIn: true, key: RETURN_CAMERA_KEY, name: RETURN_CAMERA_LABEL },
];

/** The Write / Erase / Dig blocks, one per effect (the tool bar's W, E and D tools). */
export const SOLID_CARDS: readonly BuiltInCard[] = SOLID_EFFECTS.map(
  (effect): BuiltInCard => ({ builtIn: true, key: voxelSolidCardKey(effect), name: effect.charAt(0).toUpperCase() + effect.slice(1) }),
);

/** The mod's imported models (the Import environment), each a card of its own. */
export function modelCardsOf(document: ModDocument | null): BuiltInCard[] {
  return (document === null ? [] : modelsOf(document)).map((model): BuiltInCard => ({ builtIn: true, key: modelKey(model.id), name: model.name }));
}

/** A card: built in, one of the user's own builds, or captured from a map (or one of the game's NPCs). */
export type PlacingCard = BuiltInCard | Build | CatalogueAsset;

export function isBuildCard(card: PlacingCard): card is Build {
  return "build" in card;
}

/** The picture a card shows (null: an icon, or not drawn). */
export function cardPicture(card: PlacingCard): AssetPicture | null {
  return isBuiltInCard(card) ? null : card.picture;
}

export function isBuiltInCard(card: PlacingCard): card is BuiltInCard {
  return "builtIn" in card;
}

/** The name a card shows (and its copies take): a captured group's is its first element's and how many it holds. */
export function cardName(card: PlacingCard): string {
  return isBuiltInCard(card) || isBuildCard(card) ? card.name : card.parts.length === 0 ? card.element.label : `${card.element.label} + ${card.parts.length} more`;
}

/** Why a card was not placed: a block a sublayer only has, one already there, or a second tunnel OUT. */
export type PlacingRefusal = BlockRefusal | "exitThere";

/**
 * The mod with a copy of `card` at `at`, named `name` (the name its card shows), or why not, as a click in the view
 * does it: a captured asset's copy keeps its element's turn and size (a game NPC starts straight), and the mod keeps its
 * own copy of the asset (once, however many copies place it). One of the user's builds comes whole, a new group.
 */
export function placedCard(document: ModDocument, card: PlacingCard, name: string, at: Vec3): ModDocument | PlacingRefusal {
  if (isBuildCard(card)) {
    return withBuildPlaced(document, card, at).document;
  }
  if (isBuiltInCard(card) && SUBLAYER_BLOCK_KEYS.includes(card.key)) {
    // One of a new sublayer's blocks, put back (a floor box, the intro or the return camera: one only).
    return withSublayerBlock(document, card.key, at);
  }
  // A game layer has one tunnel OUT at most.
  if (card.key === TUNNEL_OUT_KEY && hasExitTunnel(document)) {
    return "exitThere";
  }
  if (!isBuiltInCard(card)) {
    return withPlacement(withModAsset(document, card), {
      assetKey: card.key,
      label: name,
      position: at,
      // A game NPC starts straight, facing the same way as the others, whatever its place in the game.
      rotation: card.leftOutLinks === undefined ? [...card.element.rotation] : [0, 0, 0],
      scale: card.leftOutLinks === undefined ? [...card.element.scale] : [1, 1, 1],
    });
  }
  const solid = voxelSolidOfCard(card.key);
  return withPlacement(
    document,
    isModelPlacement({ assetKey: card.key })
      ? { assetKey: card.key, label: card.name, position: at, rotation: [0, 0, 0], scale: [1, 1, 1] }
      : card.key === TUNNEL_IN_KEY || card.key === TUNNEL_OUT_KEY
        ? newTunnelPlacement(card.key === TUNNEL_IN_KEY ? "arrival" : "exit", at)
        : card.key === CUSTOM_RAIN_KEY
          ? newCustomRain(at)
          : card.key === WATER_KEY
            ? newWaterBlock(at)
          : card.key === SCRIPT_KEY
            ? { assetKey: SCRIPT_KEY, label: SCRIPT_NAME, position: at, rotation: [0, 0, 0], scale: [1, 1, 1], script: DEFAULT_SCRIPT }
            : card.key === REGION_KEY
              ? newRegionPlacement(document, at)
              : card.key === TRIGGER_AREA_KEY
              ? newTriggerArea(document, at)
              : card.key === DEATH_ZONE_KEY || card.key === SURVIVE_ZONE_KEY
              ? newDangerZone(document, card.key, at)
              : card.key === BARREL_KEY
                ? { ...newBarrel(at), label: nextBarrelName(document) }
              : card.key === CAMERA_KEY
                ? newCamera(document, at)
              : solid !== null
              ? newVoxelSolid(at, solid)
              : newRecyclePair(at),
  );
}
