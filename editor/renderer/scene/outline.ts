/**
 * The outline around the selected elements, and what is drawn for each one.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { mapState } from "../map/mapState.ts";
import { MARKER_SIZE } from "../map/markers.ts";
import { instanceProxies, instanceSlots } from "../map/modelInstances.ts";
import { markerObjects, pickTargets } from "./drawnElements.ts";
import { selectionGroup } from "./scene3d.ts";

const markerProxyMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** The 3D objects to outline for an element. */
export function outlineTargets(object: SceneObject): THREE.Object3D[] {
  const targets = [...pickTargets].filter(([, shown]) => shown === object).map(([target]) => target);
  // A model drawn many times has no object of its own for each place. So an invisible one is made there, only for the
  // outline. It shares the shape of the model.
  const proxies = (instanceSlots.get(object) ?? []).map(({ mesh, index }) => {
    const proxy = new THREE.Mesh(mesh.geometry, markerProxyMaterial);
    proxy.matrixAutoUpdate = false;
    mesh.getMatrixAt(index, proxy.matrix);
    selectionGroup.add(proxy);
    // three.js does not update a matrix that is set by hand. The box of the selection needs it at once.
    proxy.updateMatrixWorld(true);
    targets.push(proxy);
    return { proxy, mesh, index };
  });
  if (proxies.length > 0) {
    instanceProxies.set(object, proxies);
  }
  for (const [markers, members] of markerObjects) {
    const index = members.indexOf(object);
    if (index < 0) {
      continue;
    }
    // It needs a box of its own, because the group of the selection deletes its boxes when the selection changes.
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(MARKER_SIZE, MARKER_SIZE, MARKER_SIZE), markerProxyMaterial);
    proxy.matrixAutoUpdate = false;
    markers.getMatrixAt(index, proxy.matrix);
    selectionGroup.add(proxy);
    mapState.selectedMarker = { markers, index, proxy };
    targets.push(proxy);
  }
  return targets;
}

/** Whether a drawing and all that holds it are shown. */
export function isDrawn(node: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = node; current !== null; current = current.parent) {
    if (!current.visible) {
      return false;
    }
  }
  return true;
}
