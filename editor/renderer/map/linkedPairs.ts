/**
 * The Recycle voxel pairs drawn in the scene, shown in the Scene mode or in the Source mode.
 */

import * as THREE from "three";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { modeOfObject } from "../scene/drawnElements.ts";
import { windowState } from "../window/windowState.ts";

/**
 * The drawings of the pairs. While the mode source is on, they are among its drawings, so a click finds them there. The
 * rest of the time, they are among the ones of the mode scene.
 */
export const recyclePairs: THREE.Object3D[] = [];

export function recycleModeNow(): "scene" | "source" {
  return windowState.currentMode === "source" ? "source" : "scene";
}

/**
 * Whether an element of the map belongs to `mode`. A RecycleVoxel belongs to its own mode, and to the mode source too.
 */
export function belongsTo(object: SceneObject, mode: EditMode): boolean {
  return modeOfObject.get(object) === mode || (mode === "source" && object.recycleTarget !== undefined && object.recycleTarget !== null);
}
