/**
 * Leaving the view through a camera of the mod, and bringing the view close to something.
 */

import * as THREE from "three";
import { AXIS_INDEXES, type Vector3 } from "../../../core/geometry/vector3.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { modState } from "../create/modState.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { putCamera, showCopyDetails } from "../window/actions.ts";
import { view } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { requestRender } from "./renderLoop.ts";
import { camera, controls, VIEW_FOVY } from "./scene3d.ts";

/** The frame of the game, over the view. It also keeps the mouse from the view. */
export const cameraFrame = makeElement("div");
cameraFrame.id = "camera-frame";
cameraFrame.hidden = true;
cameraFrame.append(makeElement("div"));

/** "Back to my view" puts the view back where it was before "See through it". */
export function leaveSeeThrough(): void {
  if (windowState.seenThrough === null) {
    return;
  }
  const { before } = windowState.seenThrough;
  windowState.seenThrough = null;
  cameraFrame.hidden = true;
  camera.fov = VIEW_FOVY;
  camera.updateProjectionMatrix();
  controls.enabled = true;
  putCamera(before);
  updateLabels();
  if (modState.selectedCopy !== null) {
    showCopyDetails();
  }
}

/**
 * A few points are often far from the others: under the map, or at its origin. This share of them does not count, on
 * each side.
 */
const FAR_SHARE = 0.05;
/** Where the camera is to show points: from the side and from above, at this many times their radius. */
const FRAME_DIRECTION = new THREE.Vector3(0.8, 0.6, 1).normalize();
const FRAME_DISTANCE = 2.2;
const SMALLEST_RADIUS = 30;
/** What the camera then draws, for each metre of the radius. */
const NEAREST_SHARE = 1 / 500;
const FARTHEST_SHARE = 200;
const NEAREST_POSSIBLE = 0.1;

/** Shows most of the points. */
export function frameOn(points: readonly Vector3[]): void {
  if (points.length === 0) {
    return;
  }
  const box = boxOfMost(points);
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(SMALLEST_RADIUS, box.getSize(new THREE.Vector3()).length() / 2);
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(FRAME_DIRECTION, radius * FRAME_DISTANCE);
  camera.near = Math.max(NEAREST_POSSIBLE, radius * NEAREST_SHARE);
  camera.far = radius * FARTHEST_SHARE;
  camera.updateProjectionMatrix();
}

/** The box around the points, without the ones that are far from the others. */
function boxOfMost(points: readonly Vector3[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const axis of AXIS_INDEXES) {
    const sorted = points.map((point) => point[axis]).sort((a, b) => a - b);
    const at = (share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
    box.min.setComponent(axis, at(FAR_SHARE));
    box.max.setComponent(axis, at(1 - FAR_SHARE));
  }
  return box;
}

/** How far the camera stops from a box: this many times its size, and never closer than this many metres. */
const CLOSE_DISTANCE = 1.5;
const CLOSEST = 25;

/** Brings the camera close to a box, without turning it. A double click does it, in View and in Create. */
export function goCloseTo(box: THREE.Box3): void {
  if (box.isEmpty()) {
    return;
  }
  leaveSeeThrough();
  const center = box.getCenter(new THREE.Vector3());
  const distance = Math.max(CLOSEST, box.getSize(new THREE.Vector3()).length() * CLOSE_DISTANCE);
  const direction = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(center);
  camera.position.copy(center).add(direction.multiplyScalar(distance));
  requestRender();
}

/** Runs once, when the window opens. */
export function setUpSeeThrough(): void {
  view.append(cameraFrame);
}
