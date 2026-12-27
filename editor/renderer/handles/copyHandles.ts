/**
 * The arrows, rings and cubes that move, turn and stretch the elements of a mod.
 */

import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { CameraEdited } from "../create/modState.ts";
import { camera, renderer, scene } from "../scene/scene3d.ts";

/** The handles are put on this invisible object. It stands where the selected element is. */
export const copyStandIn = new THREE.Object3D();
// The game turns an element in this order. The angles of the stand-in are then the ones of the element.
copyStandIn.rotation.order = "ZYX";
export const copyHandleRoot = new THREE.Group();
copyHandleRoot.visible = false;
copyHandleRoot.add(copyStandIn);
export const copyHandles = new TransformControls(camera, renderer.domElement);
copyHandleRoot.add(copyHandles.getHelper());

/** Two points nearer than this, in metres, give no direction to look in. */
const SAME_PLACE = 1e-6;

/** Puts the handles on a camera, or on the point that it looks at. */
export function placeCameraStandIn({ aim: { camera: from, lookAt }, part }: CameraEdited): void {
  const looked = new THREE.Vector3(...lookAt);
  copyStandIn.position.set(...from);
  copyStandIn.rotation.set(0, 0, 0);
  if (part === "lookAt") {
    copyStandIn.position.copy(looked);
  } else if (looked.distanceTo(copyStandIn.position) > SAME_PLACE) {
    copyStandIn.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(looked, copyStandIn.position, new THREE.Vector3(0, 1, 0)));
  }
  copyStandIn.scale.set(1, 1, 1);
}

/** Runs once, when the window opens. */
export function setUpCopyHandles(): void {
  scene.add(copyHandleRoot);
}
