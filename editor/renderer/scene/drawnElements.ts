/**
 * Which element of the map each drawing shows, so that a click on a drawing finds its element.
 */

import * as THREE from "three";
import type { Box } from "../../../core/geometry/box.ts";
import { AXIS_INDEXES } from "../../../core/geometry/vector3.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { PieceMeshData } from "../../viewer/gameModels/modelTypes.ts";
import { isSharedGeometry } from "./geometries.ts";

/** The element that each drawing shows, except for the markers and the models. One drawing shows several of these. */
export const pickTargets = new Map<THREE.Object3D, SceneObject>();
/** The objects without a model, that each mesh of markers draws. */
export const markerObjects = new Map<THREE.InstancedMesh, readonly SceneObject[]>();
export const modeOfObject = new Map<SceneObject, EditMode>();
/** What is known of each piece of the ground, by the name of the piece. */
export const pieceMaterialNames = new Map<string, string[]>();
export const pieceProblems = new Map<string, string | null>();
/** The box around each piece. It tells which rains reach the piece. */
export const pieceBoxes = new Map<string, Box>();

export function keepPieceBox(name: string, mesh: PieceMeshData): void {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of mesh.materials) {
    for (let index = 0; index + 2 < positions.length; index += 3) {
      for (const axis of AXIS_INDEXES) {
        const value = positions[index + axis] ?? 0;
        low[axis] = Math.min(low[axis], value);
        high[axis] = Math.max(high[axis], value);
      }
    }
  }
  if (low[0] <= high[0]) {
    pieceBoxes.set(name, { low, high });
  }
}

/** Takes every drawing out of a group. The geometries that other drawings use are kept. */
export function clearGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
        const geometry: THREE.BufferGeometry = node.geometry;
        if (!isSharedGeometry(geometry)) {
          geometry.dispose();
        }
      }
    });
  }
}

/** Whether a drawing is seen. It is not when its material, or anything that holds it, is hidden. */
export function shownInView(node: THREE.Object3D): boolean {
  if (node instanceof THREE.Mesh && node.material instanceof THREE.Material && !node.material.visible) {
    return false;
  }
  for (let at: THREE.Object3D | null = node; at !== null; at = at.parent) {
    if (!at.visible) {
      return false;
    }
  }
  return true;
}
