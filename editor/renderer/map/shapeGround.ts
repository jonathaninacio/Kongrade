/**
 * The ground that a map makes with simple shapes, such as a box that adds rock. It is one mesh for each shape.
 */

import type * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { placeCopy } from "../creator/placeCopy.ts";

/** What a click on this ground finds, instead of an element. */
export const SHAPE_GROUND = "shape-ground";

const grounds = new Map<SceneObject, THREE.Mesh>();
const meshes = new WeakSet<THREE.Object3D>();

export function addShapeGround(object: SceneObject, mesh: THREE.Mesh): void {
  grounds.set(object, mesh);
  meshes.add(mesh);
}

export function forgetShapeGrounds(): void {
  grounds.clear();
}

export function shapeGrounds(): readonly THREE.Mesh[] {
  return [...grounds.values()];
}

export function isShapeGround(node: THREE.Object3D): boolean {
  return meshes.has(node);
}

/** Puts the ground of a shape where the shape is now. */
export function placeShapeGround(object: SceneObject): void {
  const drawing = grounds.get(object)?.parent;
  if (drawing != null) {
    placeCopy(drawing, object);
    // The mesh already has the size of its shape.
    drawing.scale.set(1, 1, 1);
  }
}
