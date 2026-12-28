/**
 * Places what a card of the catalogue holds. The window and the AI both do it with this file, so the AI places only
 * what the user can place.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { BARREL_KEY, newBarrel, nextBarrelName } from "../blocks/barrel/barrelBlock.ts";
import { CUSTOM_RAIN_KEY, RECYCLE_VOXEL_KEY, RETURN_CANNON_KEY, TUNNEL_OUT_KEY, WATER_KEY, WORLD_RESET_KEY } from "../blocks/blockKeys.ts";
import { CAMERA_KEY, newCamera } from "../blocks/cameras/cameraBlock.ts";
import { newCustomRain } from "../blocks/customRain.ts";
import { DEATH_ZONE_KEY, newDangerZone, SURVIVE_ZONE_KEY } from "../blocks/dangerZone.ts";
import { newRecyclePair } from "../blocks/recycleVoxel.ts";
import { newRegionPlacement, REGION_KEY } from "../blocks/region/regionBlock.ts";
import { type CannonRefusal, withReturnCannon } from "../blocks/sublayer/sublayerParts.ts";
import { hasExitTunnel, newTunnelPlacement } from "../blocks/sublayer/tunnels.ts";
import { newTriggerArea, TRIGGER_AREA_KEY } from "../blocks/triggerArea.ts";
import { newVoxelSolid, voxelSolidOfCard } from "../blocks/voxelSolid.ts";
import { newWaterBlock } from "../blocks/waterBlock.ts";
import { modelKey, withModelOnce } from "../document/importedModel.ts";
import { withModAsset } from "../document/modAssets.ts";
import type { ModDocument, NewPlacement } from "../document/modDocument.ts";
import { withPinnedPlacement, withPlacement } from "../document/placementList.ts";
import { newWorldResetBlock } from "../mood/worldMood.ts";
import { newScriptBlock, SCRIPT_KEY } from "../scripts/scriptBlock.ts";
import type { BuiltInCard } from "./blockCards.ts";
import type { Build } from "./builds/build.ts";
import { withBuildPlaced } from "./builds/placeBuild.ts";
import type { AssetPicture, CatalogueAsset } from "./capturedAsset.ts";

/** A card that Kongrade makes, a build of the user, or an asset captured from a map. */
export type PlacingCard = BuiltInCard | Build | CatalogueAsset;

/** Why a card was not placed. "exitThere": the map has its tunnel to the sublayers already. */
export type CardRefusal = CannonRefusal | "exitThere";

export function isBuiltInCard(card: PlacingCard): card is BuiltInCard {
  return "builtIn" in card;
}

export function isBuildCard(card: PlacingCard): card is Build {
  return "build" in card;
}

/** Null when the card has no picture. */
export function cardPicture(card: PlacingCard): AssetPicture | null {
  return isBuiltInCard(card) ? null : card.picture;
}

/** The name on the card. The copies that it places get this name. */
export function cardName(card: PlacingCard): string {
  if (isBuiltInCard(card) || isBuildCard(card)) {
    return card.name;
  }
  const { element, parts } = card;
  return parts.length === 0 ? element.label : `${element.label} + ${parts.length} more`;
}

/** The mod with what the card holds, at the point `at`. Or the reason why the card cannot be placed. */
export function placedCard(document: ModDocument, card: PlacingCard, name: string, at: Vector3): ModDocument | CardRefusal {
  if (isBuildCard(card)) {
    return withBuildPlaced(document, card, at).document;
  }
  if (!isBuiltInCard(card)) {
    return withAssetPlaced(document, card, name, at);
  }
  if (card.key === WORLD_RESET_KEY) {
    return withPinnedPlacement(document, newWorldResetBlock(at, document.kind));
  }
  if (card.key === RETURN_CANNON_KEY) {
    return withReturnCannon(document, at);
  }
  if (card.key === TUNNEL_OUT_KEY && hasExitTunnel(document)) {
    return "exitThere";
  }
  if (card.model !== undefined) {
    const { document: withCopy, id } = withModelOnce(document, card.model);
    return withPlacement(withCopy, { assetKey: modelKey(id), label: card.name, position: at, rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  return withPlacement(document, newBlock(document, card.key, at));
}

/**
 * The mod with a copy of an asset. The copy has the turn and the size of the element in its map. A character of the
 * game stands straight instead.
 */
function withAssetPlaced(document: ModDocument, asset: CatalogueAsset, label: string, position: Vector3): ModDocument {
  const isCharacter = asset.leftOutLinks !== undefined;
  const { rotation, scale } = isCharacter ? { rotation: [0, 0, 0] as const, scale: [1, 1, 1] as const } : asset.element;
  return withPlacement(withModAsset(document, asset), { assetKey: asset.key, label, position, rotation, scale });
}

/** How each card of "Essentials" makes its block. */
const NEW_BLOCKS: ReadonlyMap<string, (document: ModDocument, at: Vector3) => NewPlacement> = new Map([
  [TUNNEL_OUT_KEY, (_, at) => newTunnelPlacement("exit", at)],
  [RECYCLE_VOXEL_KEY, (_, at) => newRecyclePair(at)],
  [CUSTOM_RAIN_KEY, (_, at) => newCustomRain(at)],
  [WATER_KEY, (_, at) => newWaterBlock(at)],
  [SCRIPT_KEY, (_, at) => newScriptBlock(at)],
  [REGION_KEY, newRegionPlacement],
  [TRIGGER_AREA_KEY, newTriggerArea],
  [DEATH_ZONE_KEY, (document, at) => newDangerZone(document, DEATH_ZONE_KEY, at)],
  [SURVIVE_ZONE_KEY, (document, at) => newDangerZone(document, SURVIVE_ZONE_KEY, at)],
  [BARREL_KEY, (document, at) => ({ ...newBarrel(at), label: nextBarrelName(document) })],
  [CAMERA_KEY, (document, at) => newCamera(document, at)],
]);

function newBlock(document: ModDocument, key: string, at: Vector3): NewPlacement {
  const solid = voxelSolidOfCard(key);
  if (solid !== null) {
    return newVoxelSolid(at, solid);
  }
  const newOne = NEW_BLOCKS.get(key);
  if (newOne === undefined) {
    throw new Error(`No block has the card "${key}".`);
  }
  return newOne(document, at);
}
