/**
 * The models that are drawn many times. One mesh draws all the objects that look the same, so a large map stays smooth.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { mapState } from "./mapState.ts";

/** The place of an object in a mesh that draws several of them. */
interface Instance {
  readonly mesh: THREE.InstancedMesh;
  readonly index: number;
}

/** The objects that each mesh draws, in order. */
export const modelInstances = new Map<THREE.InstancedMesh, readonly SceneObject[]>();
/** The instances of each object: one for each part of its model. */
export const instanceSlots = new Map<SceneObject, readonly Instance[]>();
/** The outline cannot surround one instance alone. So a selected object has a mesh of its own, that nobody sees. */
export const instanceProxies = new Map<SceneObject, readonly (Instance & { readonly proxy: THREE.Mesh })[]>();

const veils = new Map<THREE.InstancedMesh, THREE.InstancedMesh>();
const helper = new THREE.Object3D();

export function addInstances(mesh: THREE.InstancedMesh, veil: THREE.InstancedMesh, objects: readonly SceneObject[]): void {
  modelInstances.set(mesh, objects);
  veils.set(mesh, veil);
  objects.forEach((object, index) => instanceSlots.set(object, [...(instanceSlots.get(object) ?? []), { mesh, index }]));
}

export function forgetInstances(): void {
  modelInstances.clear();
  instanceSlots.clear();
  instanceProxies.clear();
  veils.clear();
}

/** Puts the instances of an object where the object is now. */
export function placeInstancesOf(object: SceneObject): void {
  moveInstancesOf(object);
  refreshBounds((instanceSlots.get(object) ?? []).map(({ mesh }) => mesh));
}

/** Puts every instance in its place. It is quicker than placing the objects one by one. */
export function placeAllInstances(objects: Iterable<SceneObject> = instanceSlots.keys()): void {
  const meshes = new Set<THREE.InstancedMesh>();
  for (const object of objects) {
    moveInstancesOf(object);
    instanceSlots.get(object)?.forEach(({ mesh }) => meshes.add(mesh));
  }
  refreshBounds(meshes);
}

function moveInstancesOf(object: SceneObject): void {
  const matrix = matrixOf(object);
  for (const { mesh, index } of instanceSlots.get(object) ?? []) {
    mesh.setMatrixAt(index, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
  for (const { proxy } of instanceProxies.get(object) ?? []) {
    proxy.matrix.copy(matrix);
    proxy.updateMatrixWorld(true);
  }
}

/** While other elements are shown alone, the object has no size. */
function matrixOf(object: SceneObject): THREE.Matrix4 {
  placeCopy(helper, object);
  if (mapState.isolated?.has(object) === false) {
    helper.scale.setScalar(0);
  }
  helper.updateMatrix();
  return helper.matrix;
}

/** The camera only draws a mesh whose bounds it sees. */
function refreshBounds(meshes: Iterable<THREE.InstancedMesh>): void {
  for (const mesh of meshes) {
    mesh.computeBoundingSphere();
    veils.get(mesh)?.computeBoundingSphere();
  }
}
