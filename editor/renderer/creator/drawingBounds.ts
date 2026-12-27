/**
 * How much room the drawings of the elements of a mod take in the view.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { isTunnel } from "../create/modElements.ts";
import { raycaster } from "../scene/picking.ts";
import { bakedDrawingOf, drawingOf, tunnelRing } from "./findDrawing.ts";

const DOWN = new THREE.Vector3(0, -1, 0);

/** The box around some elements or tunnels. It is empty when none of them is drawn. */
export function boxAround(ids: readonly string[]): THREE.Box3 {
  const drawings = ids.flatMap((id) => (isTunnel(id) ? [tunnelRing(id)] : [drawingOf(id), bakedDrawingOf(id)]));
  const box = new THREE.Box3();
  drawings.filter((drawing) => drawing !== undefined).forEach((drawing) => box.expandByObject(drawing));
  return box;
}

/** The place on top of an element where DK can land: over its middle. The baked terrain is used when there is one. */
export function topOf(placement: ModPlacement): Vector3 {
  const tops = [bakedDrawingOf(placement.id), drawingOf(placement.id)].map((drawing) => (drawing === undefined ? null : topOfDrawing(drawing)));
  return tops.find((top) => top !== null) ?? placement.position;
}

function topOfDrawing(drawing: THREE.Object3D): Vector3 | null {
  drawing.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(drawing);
  if (box.isEmpty()) {
    return null;
  }
  const { x, z } = box.getCenter(new THREE.Vector3());
  raycaster.set(new THREE.Vector3(x, box.max.y + 1, z), DOWN);
  const hit = raycaster.intersectObject(drawing, true).find(({ object }) => object instanceof THREE.Mesh);
  return [x, hit?.point.y ?? box.max.y, z];
}
