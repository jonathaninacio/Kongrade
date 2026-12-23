/**
 * The modes each element of Create shows in: one element, one mode, the same table as View's
 * (editor/viewer/editModes.ts).
 *
 *   - scene:  what the player sees: rock, objects, characters, enemies, bananas, barrels, tunnels (see-through elsewhere);
 *   - source: what makes the ground: the Write / Erase / Dig blocks and the rains;
 *   - area:   the invisible boxes: the floor boxes, the map border, water, the Trigger areas, the World mood;
 *   - action: what makes things happen: the scripts and the switches.
 *
 * A RecycleVoxel is in two: it shows in the scene and works on the ground. The cameras and the regions are in every mode:
 * a camera is aimed at what the other modes show, and a region is a place, not a kind of element.
 */

import { hasCameras } from "./cameraViews.ts";
import type { EditMode } from "./editModes.ts";
import { floorBoxOf, isCustomRain, isRecyclePair, isVoxelSolid, isWaterBlock, isWorldResetBlock, type ModPlacement } from "./modDocument.ts";
import { isRegion } from "./regionBlock.ts";
import { isScriptBlock } from "./scriptBlock.ts";
import { isSwitchAnd } from "./switchLinks.ts";
import { isTriggerArea } from "./triggerArea.ts";
import { isDangerZone } from "./dangerZone.ts";

/** The modes an element shows in, the one it is chosen in first; null: drawn in every mode. */
export function modesOfPlacement(placement: ModPlacement): readonly [EditMode, ...EditMode[]] | null {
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
    // Where every fall ends: seen in every mode, as it always was; chosen in the Area mode.
    return ["area", "scene", "source", "action"];
  }
  if (floorBoxOf(placement) !== null || isWaterBlock(placement) || isTriggerArea(placement) || isDangerZone(placement) || isWorldResetBlock(placement)) {
    return ["area"];
  }
  if (isScriptBlock(placement) || isSwitchAnd(placement)) {
    return ["action"];
  }
  // What the game draws: solid in the Scene mode, see-through in the others.
  return null;
}
