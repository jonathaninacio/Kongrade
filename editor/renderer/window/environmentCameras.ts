/**
 * The camera of each environment, kept while the user is in another one.
 */

import * as THREE from "three";
import type { SessionCamera } from "../../viewer/document/editorSession.ts";
import type { Environment } from "../../viewer/screen/environments.ts";
import { pointAhead } from "../scene/orbitDepth.ts";
import { camera, controls, creatorScene, firstPerson } from "../scene/scene3d.ts";
import { putCamera } from "./actions.ts";
import { windowState } from "./windowState.ts";

/** The camera of each environment: where it is, and the point that it turns around. */
export const cameras: Record<Environment, SessionCamera | null> = { view: null, create: null, script: null, export: null, voxelize: null };

export function cameraNow(): SessionCamera {
  if (windowState.seenThrough !== null) {
    return windowState.seenThrough.before;
  }
  // In first person, the camera turns around no point. The one of the controls is still where it was before the visit.
  const target = firstPerson.isActive ? pointAhead() : controls.target;
  return { position: camera.position.toArray(), target: target.toArray() };
}

/** Where the camera is when the mod is empty: in front of its middle. */
const EMPTY_MOD_DISTANCE = 400;
/** A mod smaller than this, in metres, is seen from as far as one of this size. */
const SMALLEST_FRAMED = 60;
/**
 * The distance and the height of the camera. The first one is a share of the size of the mod, the second one of the
 * distance.
 */
const FRAME_DISTANCE = 1.6;
const FRAME_HEIGHT = 0.15;

/** Shows the whole mod from the side, with its two tunnels and all that is between them. */
export function frameMod(): void {
  const bounds = creatorScene.bounds();
  if (bounds.isEmpty()) {
    putCamera({ position: [0, 0, EMPTY_MOD_DISTANCE], target: [0, 0, 0] });
    return;
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const distance = Math.max(size.x, size.y, SMALLEST_FRAMED) * FRAME_DISTANCE;
  putCamera({ position: [center.x, center.y + distance * FRAME_HEIGHT, center.z + distance], target: center.toArray() });
}
