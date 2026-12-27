/**
 * A 3D group made of a list of drawings.
 */

import * as THREE from "three";

/** The list can be empty. Then `add` is not called, because three.js would write an error in the console. */
export function drawingGroup(drawings: readonly THREE.Object3D[]): THREE.Group {
  const group = new THREE.Group();
  drawings.forEach((drawing) => group.add(drawing));
  return group;
}
