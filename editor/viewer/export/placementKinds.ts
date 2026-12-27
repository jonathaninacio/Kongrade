/**
 * Sorts the elements of a mod by what the export makes of them.
 */

import { isBarrel } from "../blocks/barrel/barrelBlock.ts";
import { RECYCLE_VOXEL_KEY } from "../blocks/blockKeys.ts";
import { isCamera } from "../blocks/cameras/cameraBlock.ts";
import { isMovingCamera } from "../blocks/cameras/movingCameras.ts";
import { isCustomRain } from "../blocks/customRain.ts";
import { isDangerZone } from "../blocks/dangerZone.ts";
import { floorBoxOf } from "../blocks/sublayer/floorBoxes.ts";
import { isReturnCannon } from "../blocks/sublayer/sublayerParts.ts";
import { tunnelOfPlacement } from "../blocks/sublayer/tunnels.ts";
import { isTriggerArea } from "../blocks/triggerArea.ts";
import { isVoxelSolid } from "../blocks/voxelSolid.ts";
import { isWaterBlock } from "../blocks/waterBlock.ts";
import { isModelPlacement } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { isWorldResetBlock } from "../mood/worldMood.ts";
import { isScriptBlock } from "../scripts/scriptBlock.ts";
import { isSwitchAnd } from "../switches/andBlock.ts";

/** What an element is for the export. "copy" is a copy of something of the game. */
export type PlacementKind =
  | "tunnel"
  | "recyclePair"
  | "movingCamera"
  | "floorBox"
  | "worldMood"
  | "water"
  | "customRain"
  | "solid"
  | "script"
  | "camera"
  | "triggerArea"
  | "dangerZone"
  | "andBlock"
  | "barrel"
  | "returnCannon"
  | "model"
  | "copy";

export type PlacementsByKind = Readonly<Record<PlacementKind, readonly ModPlacement[]>>;

/** How each kind is recognised. An element that none of them recognises is a copy of something of the game. */
const TESTS: readonly (readonly [PlacementKind, (placement: ModPlacement) => boolean])[] = [
  ["tunnel", (placement) => tunnelOfPlacement(placement) !== null],
  ["recyclePair", (placement) => placement.assetKey === RECYCLE_VOXEL_KEY],
  ["movingCamera", isMovingCamera],
  ["floorBox", (placement) => floorBoxOf(placement) !== null],
  ["worldMood", isWorldResetBlock],
  ["water", isWaterBlock],
  ["customRain", isCustomRain],
  ["solid", isVoxelSolid],
  ["script", isScriptBlock],
  ["camera", isCamera],
  ["triggerArea", isTriggerArea],
  ["dangerZone", isDangerZone],
  ["andBlock", isSwitchAnd],
  ["barrel", isBarrel],
  ["returnCannon", isReturnCannon],
  ["model", isModelPlacement],
];

function kindOfPlacement(placement: ModPlacement): PlacementKind {
  return TESTS.find(([, isOfKind]) => isOfKind(placement))?.[0] ?? "copy";
}

/** The elements of each kind, in the order that the mod has them. */
export function placementsByKind(document: ModDocument): PlacementsByKind {
  const sorted: Record<PlacementKind, ModPlacement[]> = {
    tunnel: [],
    recyclePair: [],
    movingCamera: [],
    floorBox: [],
    worldMood: [],
    water: [],
    customRain: [],
    solid: [],
    script: [],
    camera: [],
    triggerArea: [],
    dangerZone: [],
    andBlock: [],
    barrel: [],
    returnCannon: [],
    model: [],
    copy: [],
  };
  for (const placement of document.placements) {
    sorted[kindOfPlacement(placement)].push(placement);
  }
  return sorted;
}
