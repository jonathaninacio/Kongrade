/**
 * Which element of a mod is under the mouse, and the place that the mouse points at.
 */

import * as THREE from "three";
import { boxAround } from "../creator/drawingBounds.ts";
import { BARREL_PARTS } from "../scene/barrelDrawing.ts";
import { cameraPartOfNode } from "../scene/cameraDrawing.ts";
import { pickTargets, shownInView } from "../scene/drawnElements.ts";
import { aim, raycaster } from "../scene/picking.ts";
import { creatorScene, modeGroups, previewGroup, previewSurfaces } from "../scene/scene3d.ts";
import { goCloseTo } from "../scene/seeThrough.ts";
import { cutAway } from "../slice/slicePlane.ts";
import { gameLayerShown } from "./modElements.ts";
import type { CopyPart } from "./modState.ts";

/** Goes close to an element or a tunnel. */
export function focusCopy(id: string): void {
  goCloseTo(boxAround([id]));
}

/**
 * The copy or the tunnel that a click hits in Create. For a RecycleVoxel, the answer also says which of its two boxes.
 * Null: nothing is hit.
 */
export function copyAt(event: MouseEvent): { id: string; box?: CopyPart } | null {
  aim(event);
  let node: THREE.Object3D | null =
    raycaster.intersectObjects([...creatorScene.surfaces, ...previewSurfaces], false).find((hit) => shownInView(hit.object))?.object ?? null;
  let box: CopyPart | undefined;
  while (node !== null && node !== creatorScene.group && node !== previewGroup) {
    if (node.name === "recycle-source" || node.name === "recycle-target") {
      box = node.name === "recycle-source" ? "source" : "target";
    }
    // A camera, or the ball that shows what it looks at.
    box = cameraPartOfNode(node.name) ?? box;
    // On a barrel, the ring selects its landing, and the rest selects the barrel.
    if (node.name === BARREL_PARTS.landing || node.name === BARREL_PARTS.model) {
      box = node.name === BARREL_PARTS.landing ? "landing" : "barrel";
    }
    if (node.name.startsWith("placement-")) {
      const id = node.name.slice("placement-".length);
      return box === undefined ? { id } : { id, box };
    }
    if (node.name === "tunnel-arrival" || node.name === "tunnel-exit") {
      return { id: node.name.slice("tunnel-".length) };
    }
    node = node.parent;
  }
  return null;
}

/**
 * The point under the mouse in Create. It is on a copy or on a tunnel, or on the ground of the game when this ground is
 * shown.
 */
export function createHit(): THREE.Intersection | undefined {
  const own = raycaster
    .intersectObjects([...creatorScene.surfaces, ...previewSurfaces], false)
    .sort((a, b) => a.distance - b.distance)
    .find((hit) => shownInView(hit.object));
  if (!gameLayerShown()) {
    return own;
  }
  const ground = raycaster.intersectObject(modeGroups.scene, true).find((candidate) => pickTargets.has(candidate.object) && !cutAway(candidate));
  return own === undefined || (ground !== undefined && ground.distance < own.distance) ? ground : own;
}
