/**
 * Which element is under the mouse, and the place it points at.
 */

import * as THREE from "three";
import { isDistantView } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { modelInstances } from "../map/modelInstances.ts";
import { isShapeGround, SHAPE_GROUND } from "../map/shapeGround.ts";
import { cutAway } from "../slice/slicePlane.ts";
import { windowState } from "../window/windowState.ts";
import { markerObjects, pickTargets, shownInView } from "./drawnElements.ts";
import { isDrawn } from "./outline.ts";
import { camera, modeGroups, renderer } from "./scene3d.ts";

export const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

/** Aims at the point of the view under the mouse. */
export function aim(event: MouseEvent): void {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}

export function pick(event: MouseEvent): SceneObject | null {
  const found = pickAny(event);
  return found === SHAPE_GROUND ? null : found;
}

/** What a click reaches first in the current mode. */
export function pickAny(event: MouseEvent): SceneObject | typeof SHAPE_GROUND | null {
  aim(event);
  for (const hit of raycaster.intersectObject(modeGroups[windowState.currentMode], true)) {
    if (cutAway(hit) || !isDrawn(hit.object) || !shownInView(hit.object)) {
      continue;
    }
    if (isShapeGround(hit.object)) {
      return SHAPE_GROUND;
    }
    const found = elementOf(hit);
    if (found !== undefined && (windowState.skyShown || !isDistantView(found))) {
      return found;
    }
  }
  return null;
}

/**
 * The element that was reached. The objects with the same model share one mesh, so their number tells which one it is.
 */
function elementOf({ object, instanceId }: THREE.Intersection): SceneObject | undefined {
  if (!(object instanceof THREE.InstancedMesh)) {
    return pickTargets.get(object);
  }
  const elements = markerObjects.get(object) ?? modelInstances.get(object);
  return instanceId === undefined ? undefined : elements?.[instanceId];
}
