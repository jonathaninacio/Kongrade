/**
 * Puts the camera of the view at a place, turned to a point.
 */

import * as THREE from "three";
import type { SessionCamera } from "../../viewer/document/editorSession.ts";
import { DEFAULT_ORBIT } from "../../viewer/screen/orbitDepth.ts";
import { setFirstPerson } from "./firstPerson.ts";
import { requestRender } from "./renderLoop.ts";
import { camera, controls, firstPerson } from "./scene3d.ts";
import { leaveSeeThrough } from "./seeThrough.ts";

/** Nearer than this to its point, in metres, the camera could not turn around it. */
const NEAREST_POINT = 1;

export function moveCamera({ position, target }: SessionCamera): void {
  leaveSeeThrough();
  if (firstPerson.isActive) {
    setFirstPerson(false);
  }
  camera.position.set(...position);
  controls.target.set(...target);
  if (camera.position.distanceTo(controls.target) < NEAREST_POINT) {
    movePointAway();
  }
  controls.update();
  // The user may click before the view is drawn again, so the place of the camera is worked out now.
  camera.updateMatrixWorld();
  requestRender();
}

/** Puts the point farther, in the same direction. */
function movePointAway(): void {
  const ahead = new THREE.Vector3().subVectors(controls.target, camera.position);
  if (ahead.lengthSq() === 0) {
    ahead.set(0, 0, -1);
  }
  controls.target.copy(camera.position).addScaledVector(ahead.normalize(), DEFAULT_ORBIT);
}
