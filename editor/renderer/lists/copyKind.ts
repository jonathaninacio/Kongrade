/**
 * What kind of element a copy of the mod is, in one word, for the lists.
 */

import { isBarrel } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { hasCameras } from "../../viewer/blocks/cameras/cameraViews.ts";
import { isCustomRain } from "../../viewer/blocks/customRain.ts";
import { isDeathZone, isSurviveZone } from "../../viewer/blocks/dangerZone.ts";
import { isRecyclePair } from "../../viewer/blocks/recycleVoxel.ts";
import { isRegion } from "../../viewer/blocks/region/regionBlock.ts";
import { floorBoxOf } from "../../viewer/blocks/sublayer/floorBoxes.ts";
import { isReturnCannon } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { tunnelOfPlacement } from "../../viewer/blocks/sublayer/tunnels.ts";
import { isTriggerArea } from "../../viewer/blocks/triggerArea.ts";
import { isVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import { isWaterBlock } from "../../viewer/blocks/waterBlock.ts";
import { isModelPlacement } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { elementKind } from "../../viewer/gameMap/elementKind.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { isWorldResetBlock } from "../../viewer/mood/worldMood.ts";
import { isScriptBlock } from "../../viewer/scripts/scriptBlock.ts";
import { isSwitchAnd } from "../../viewer/switches/andBlock.ts";
import { copyObjectOf } from "../create/modElements.ts";
import { text } from "../strings.ts";

interface CopyKind {
  readonly isKind: (placement: ModPlacement) => boolean;
  readonly name: string;
}

/** The kinds that the editor itself makes. The first one that fits gives the name. */
const COPY_KINDS: readonly CopyKind[] = [
  { isKind: (placement) => tunnelOfPlacement(placement) !== null, name: text.tunnelKind },
  { isKind: isRecyclePair, name: text.recycleKind },
  { isKind: isBarrel, name: text.barrelKind },
  { isKind: isReturnCannon, name: text.cannonKind },
  { isKind: isWorldResetBlock, name: text.worldResetKind },
  { isKind: isCustomRain, name: text.customRainKind },
  { isKind: isWaterBlock, name: text.waterKind },
  { isKind: isVoxelSolid, name: text.solidKind },
  { isKind: isScriptBlock, name: text.scriptKind },
  { isKind: isRegion, name: text.regionKind },
  { isKind: isTriggerArea, name: text.triggerAreaKind },
  { isKind: (placement) => isDeathZone(placement) || floorBoxOf(placement) === "deathZone", name: text.deathZoneKind },
  { isKind: isSurviveZone, name: text.surviveZoneKind },
  { isKind: (placement) => floorBoxOf(placement) === "worldWall", name: text.worldWallKind },
  { isKind: isSwitchAnd, name: text.andKind },
  { isKind: isModelPlacement, name: text.importedKind },
  { isKind: (placement) => floorBoxOf(placement) !== null, name: text.floorKind },
  { isKind: hasCameras, name: text.cameraKind },
];

/** `object` is the copy as View shows it. A copy of an element of the game has the kind that View gives it. */
export function copyKind(placement: ModPlacement, object: SceneObject | null = copyObjectOf(placement)): string {
  const known = COPY_KINDS.find(({ isKind }) => isKind(placement));
  return known?.name ?? (object === null ? "" : elementKind(object));
}
