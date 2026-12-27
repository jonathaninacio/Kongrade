/**
 * The small cubes that show the objects of a map that have no model.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { withDither } from "../scene/dither.ts";
import { markerObjects, modeOfObject } from "../scene/drawnElements.ts";
import { markerColor } from "../scene/elementColors.ts";
import { track } from "../scene/looks.ts";
import { isModded, markerMaterialsBySide, updateVeil } from "../scene/modColors.ts";
import { camera, controls, modeGroups } from "../scene/scene3d.ts";
import { view } from "../window/pageElements.ts";
import { mapState } from "./mapState.ts";

/** The side of a cube, in metres. */
export const MARKER_SIZE = 1.6;
/** A cube is never smaller than this on the screen, so that a far one can still be seen. */
const SMALLEST_IN_PIXELS = 9;

interface MarkerKind {
  readonly mode: EditMode;
  readonly color: number;
  readonly isOfMod: boolean;
}

/** Runs once, when the window opens. */
export function setUpMarkers(): void {
  controls.addEventListener("change", resizeMarkers);
}

/** The cubes with the same mode and the same colour are drawn together. */
export function buildMarkers(objects: readonly SceneObject[]): void {
  const kinds = new Map<string, MarkerKind>();
  const members = Map.groupBy(objects, (object) => {
    const mode = modeOfObject.get(object) ?? "action";
    const kind = { mode, color: markerColor(object, mode), isOfMod: isModded(object) };
    const key = `${kind.mode}|${kind.color}|${kind.isOfMod}`;
    kinds.set(key, kind);
    return key;
  });
  for (const [key, kind] of kinds) {
    addMarkers(kind, members.get(key) ?? []);
  }
  updateVeil();
  resizeMarkers();
}

function addMarkers({ mode, color, isOfMod }: MarkerKind, objects: readonly SceneObject[]): void {
  const material = track(withDither(new THREE.MeshStandardMaterial({ color, roughness: 0.6 })), "marker", mode);
  markerMaterialsBySide[isOfMod ? "mod" : "original"].add(material);
  const markers = new THREE.InstancedMesh(new THREE.BoxGeometry(MARKER_SIZE, MARKER_SIZE, MARKER_SIZE), material, objects.length);
  markerObjects.set(markers, objects);
  modeGroups[mode].add(markers);
}

/** Gives each cube its place, and a size that can be seen from the camera. */
export function resizeMarkers(): void {
  for (const [markers, objects] of markerObjects) {
    // In the Scene mode the cubes keep their size, so that the far ones do not cover the view.
    const keepsSize = markers.parent === modeGroups.scene;
    objects.forEach((object, index) => markers.setMatrixAt(index, markerPlace(object, keepsSize)));
    markers.instanceMatrix.needsUpdate = true;
    markers.computeBoundingSphere();
  }
  const { selectedMarker } = mapState;
  if (selectedMarker !== null) {
    // The outline of the selected cube is drawn around its proxy.
    selectedMarker.markers.getMatrixAt(selectedMarker.index, selectedMarker.proxy.matrix);
  }
}

/** The place of an object is the middle of the base of its cube. */
function markerPlace(object: SceneObject, keepsSize: boolean): THREE.Matrix4 {
  const place = new THREE.Vector3(...object.position);
  const smallest = place.distanceTo(camera.position) * metresPerPixel() * SMALLEST_IN_PIXELS;
  const side = keepsSize ? MARKER_SIZE : Math.max(MARKER_SIZE, smallest);
  place.y += side / 2;
  const isHidden = mapState.isolated !== null && !mapState.isolated.has(object);
  const scale = isHidden ? 0 : side / MARKER_SIZE;
  return new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(place);
}

/** What one pixel of the view covers, one metre in front of the camera. */
function metresPerPixel(): number {
  return (2 * Math.tan((camera.fov * DEGREES) / 2)) / Math.max(1, view.clientHeight);
}
