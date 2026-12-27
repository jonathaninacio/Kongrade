/**
 * Which sublayer of the map is loaded, and what is outside of it.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { inHeights, type Sublayer } from "../../viewer/gameMap/sublayers.ts";
import { hiddenByIsolation } from "../scene/isolatedElements.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { mapState } from "./mapState.ts";

/**
 * The drawings that are completely above or below the sublayer shown, and are hidden for it (`hideOutsideSublayer`).
 */
export const hiddenBySublayer: THREE.Object3D[] = [];

/** The two planes that cut what is above and below the chosen sublayer. */
export const sublayerPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)] as const;

export function shownSublayer(): Sublayer | undefined {
  return mapState.chosenSublayer === null ? undefined : mapState.sublayers.find((sublayer) => sublayer.index === mapState.chosenSublayer);
}

/**
 * What is wholly above or below the sublayer is not drawn at all. The graphics card would else work for nothing. The
 * models drawn many times at once stay, because one drawing can have some at every height. The planes cut them.
 */
export function hideOutsideSublayer(): void {
  for (const node of hiddenBySublayer) {
    node.visible = !hiddenByIsolation.includes(node);
  }
  hiddenBySublayer.length = 0;
  const chosen = shownSublayer();
  if (chosen === undefined) {
    requestRender();
    return;
  }
  const box = new THREE.Box3();
  for (const group of Object.values(modeGroups)) {
    group.updateMatrixWorld(true);
    for (const child of group.children) {
      if (!child.visible || child instanceof THREE.InstancedMesh) {
        continue;
      }
      box.setFromObject(child);
      if (!box.isEmpty() && (box.max.y < chosen.bottom || box.min.y > chosen.top)) {
        child.visible = false;
        hiddenBySublayer.push(child);
      }
    }
  }
  requestRender();
}

/**
 * Whether an element is in what is loaded. Its height says it, because the game gives no floor to its elements. The
 * other ones are known, but not drawn.
 */
export function isLoaded(object: SceneObject): boolean {
  const chosen = shownSublayer();
  return chosen === undefined || inHeights(object.position[1], chosen);
}

/** Whether a point is outside the sublayer loaded alone. Nothing is drawn there, and a click goes through it. */
export function outsideSublayer(point: THREE.Vector3): boolean {
  const chosen = shownSublayer();
  return chosen !== undefined && (point.y < chosen.bottom || point.y > chosen.top);
}
