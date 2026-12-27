/**
 * The modes of the page "Create" that show each element of a mod. A mode shows what the user works on, and makes the
 * rest see-through:
 *   - "scene": what the player sees;
 *   - "source": what makes the ground, such as the blocks and the rains;
 *   - "area": the invisible boxes;
 *   - "action": the scripts and the switches.
 *
 * The page "View" has the same modes (`gameMap/editModes.ts`).
 */

import { hasCameras } from "../blocks/cameras/cameraViews.ts";
import { isCustomRain } from "../blocks/customRain.ts";
import { isDangerZone } from "../blocks/dangerZone.ts";
import { isRecyclePair } from "../blocks/recycleVoxel.ts";
import { isRegion } from "../blocks/region/regionBlock.ts";
import { floorBoxOf } from "../blocks/sublayer/floorBoxes.ts";
import { isTriggerArea } from "../blocks/triggerArea.ts";
import { isVoxelSolid } from "../blocks/voxelSolid.ts";
import { isWaterBlock } from "../blocks/waterBlock.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import type { EditMode } from "../gameMap/editModes.ts";
import { isWorldResetBlock } from "../mood/worldMood.ts";
import { isScriptBlock } from "../scripts/scriptBlock.ts";
import { isSwitchAnd } from "../switches/andBlock.ts";

/**
 * The modes that show the element. The first one is the mode where the user works on it. Null: all the modes show it.
 */
export function modesOfPlacement(placement: ModPlacement): readonly [EditMode, ...EditMode[]] | null {
  // The user aims a camera at what the other modes show. A region is a place of the map, whatever is in it.
  if (hasCameras(placement) || isRegion(placement)) {
    return null;
  }
  if (isVoxelSolid(placement) || isCustomRain(placement)) {
    return ["source"];
  }
  if (isRecyclePair(placement)) {
    return ["scene", "source"];
  }
  if (floorBoxOf(placement) === "deathZone") {
    return ["area", "scene", "source", "action"];
  }
  if (isInvisibleBox(placement)) {
    return ["area"];
  }
  return isScriptBlock(placement) || isSwitchAnd(placement) ? ["action"] : null;
}

function isInvisibleBox(placement: ModPlacement): boolean {
  return floorBoxOf(placement) !== null || [isWaterBlock, isTriggerArea, isDangerZone, isWorldResetBlock].some((isKind) => isKind(placement));
}
