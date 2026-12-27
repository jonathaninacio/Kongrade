/**
 * Keeps the point the view turns around on what the user looks at, so that zooming never stops short of it.
 */

import * as THREE from "three";
import { orbitDepth } from "../../viewer/screen/orbitDepth.ts";
import { createHit } from "../create/elementUnderMouse.ts";
import { gameLayerShown } from "../create/modElements.ts";
import { cutAway } from "../slice/slicePlane.ts";
import { windowState } from "../window/windowState.ts";
import { shownInView } from "./drawnElements.ts";
import { isDrawn } from "./outline.ts";
import { aim, raycaster } from "./picking.ts";
import { camera, controls, creatorScene, firstPerson, modeGroups, renderer } from "./scene3d.ts";

/**
 * What is under the mouse, once `aim` is done. In Create it is a copy or the map, and elsewhere a drawing of the mode.
 */
export function viewHit(): THREE.Intersection | undefined {
  if (windowState.environment === "create") {
    return createHit();
  }
  return raycaster.intersectObject(modeGroups[windowState.currentMode], true).find((hit) => !cutAway(hit) && isDrawn(hit.object) && shownInView(hit.object));
}

/** The distance to a hit, measured along the view, in metres. */
export function depthOf(hit: THREE.Intersection | undefined): number | null {
  return hit === undefined ? null : depthOfPoint(hit.point);
}

function depthOfPoint(point: THREE.Vector3): number {
  return new THREE.Vector3().subVectors(point, camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
}

/** How far ahead of the camera the point is that it turns around when nothing else says where, in metres. */
export const AHEAD_METRES = 20;

export function pointAhead(): THREE.Vector3 {
  return camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(AHEAD_METRES));
}

/** Puts the point that the camera turns around straight ahead of it, at `depth`. The camera does not move. */
export function setOrbitDepth(depth: number): void {
  controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), depth);
}

/**
 * A zoom starts after a moment without the wheel. The point that the camera turns around then goes as far as what is
 * under the mouse. The wheel can so zoom toward it, and is never stuck on a point close to the camera.
 */
const WHEEL_GESTURE_MILLISECONDS = 300;

/** Runs once, when the window opens. */
export function setUpOrbitDepth(): void {
  renderer.domElement.addEventListener(
    "wheel",
    (event) => {
      const now = performance.now();
      const starts = now - windowState.lastWheel > WHEEL_GESTURE_MILLISECONDS;
      windowState.lastWheel = now;
      if (!starts || firstPerson.isActive || !controls.enabled) {
        return;
      }
      aim(event);
      const bounds = new THREE.Box3().setFromObject(windowState.environment === "create" ? creatorScene.group : modeGroups[windowState.currentMode]);
      if (windowState.environment === "create" && gameLayerShown()) {
        bounds.union(new THREE.Box3().setFromObject(modeGroups.scene));
      }
      const outside = !bounds.isEmpty() && !bounds.containsPoint(camera.position);
      const middle = outside
        ? depthOfPoint(bounds.getCenter(new THREE.Vector3()))
        : null;
      setOrbitDepth(orbitDepth(camera.position.distanceTo(controls.target), depthOf(viewHit()), middle));
    },
    // This must run before the controls of the camera get the event. On the same element, the listeners with
    // `capture` come first.
    { capture: true, passive: true },
  );
}
