/**
 * What a camera of the mod shows: its small picture, and the frame seen when the user looks through it.
 */

import * as THREE from "three";
import { aimReach, CAMERA_DISTANCE_LIMITS, type CameraAim } from "../../viewer/blocks/cameras/cameraAngles.ts";
import { createHit } from "../create/elementUnderMouse.ts";
import { editedCamera } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { copyHandleRoot } from "../handles/copyHandles.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { cameraNow } from "../window/environmentCameras.ts";
import { view } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { aimThreeCamera } from "./cameraDrawing.ts";
import { CameraPicture, drawnWithout, frameInView } from "./cameraPicture.ts";
import { setFirstPerson } from "./firstPerson.ts";
import { raycaster } from "./picking.ts";
import { requestRender } from "./renderLoop.ts";
import { camera, controls, creatorScene, firstPerson, modeGroups, renderer, scene } from "./scene3d.ts";
import { cameraFrame } from "./seeThrough.ts";

/**
 * What Create draws and the game would not show. It is hidden in the picture of a camera, and while the view looks
 * through a camera.
 */
export function editorDrawings(): THREE.Object3D[] {
  return [copyHandleRoot, modeGroups.area, modeGroups.action, ...creatorScene.editorOnly()];
}

/** The picture in the Properties of the selected camera. */
export const cameraPicture = new CameraPicture({ renderer, scene, editorOnly: editorDrawings });
/**
 * The room around the frame, in pixels. The menu, the buttons of the camera and the tools are at the edges of the view,
 * so they never cover the frame.
 */
const FRAME_MARGINS = { width: 128, height: 224 };

/** Where the camera of "See through it" is now, and what it looks at. Null when the camera does not exist any more. */
export function seenAim(): CameraAim | null {
  const placement = modState.modDocument?.placements.find((candidate) => candidate.id === windowState.seenThrough?.id);
  return editedCamera(placement)?.aim ?? null;
}

/** Puts the view where a camera is. Inside the frame, it has the angle of view of the game. */
export function lookThrough(aim: CameraAim): void {
  const height = view.clientHeight;
  const frame = frameInView(height, { width: windowState.viewFreeWidth - FRAME_MARGINS.width, height: height - FRAME_MARGINS.height });
  camera.fov = frame.fovy;
  camera.updateProjectionMatrix();
  aimThreeCamera(camera, aim.camera, aim.lookAt);
  const shown = cameraFrame.firstElementChild;
  if (shown instanceof HTMLElement) {
    shown.style.width = `${Math.round(frame.width)}px`;
    shown.style.height = `${Math.round(frame.height)}px`;
    // The middle of the view is between the floating windows (see `updateViewCenter`).
    shown.style.left = `${Math.round(view.clientWidth / 2 - windowState.viewShift)}px`;
  }
}

/** "See through it" puts the view where the selected camera is. */
export function startSeeThrough(id: string): void {
  if (firstPerson.isActive) {
    setFirstPerson(false);
  }
  windowState.seenThrough = { id, before: cameraNow() };
  controls.enabled = false;
  cameraFrame.hidden = false;
  updateLabels();
  requestRender();
}

/**
 * A camera put where the user is. It looks at what is in the middle of the view. When nothing is there, it looks as far
 * as `old` did.
 */
export function aimOfMyView(id: string, old: CameraAim): CameraAim {
  const ahead = camera.getWorldDirection(new THREE.Vector3());
  raycaster.set(camera.position, ahead);
  const drawn = creatorScene.group.getObjectByName(`placement-${id}`);
  let hit: THREE.Intersection | undefined;
  drawnWithout(drawn === undefined ? [] : [drawn], () => (hit = createHit()));
  const [nearest, farthest] = CAMERA_DISTANCE_LIMITS;
  const distance = Math.min(farthest, Math.max(nearest, hit?.distance ?? aimReach(old).distance));
  return { camera: camera.position.toArray(), lookAt: camera.position.clone().addScaledVector(ahead, distance).toArray() };
}
