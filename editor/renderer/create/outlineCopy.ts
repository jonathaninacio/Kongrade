/**
 * The outline around the selected elements of a mod in the 3D view.
 */

import * as THREE from "three";
import { cameraViewsOf, hasCameras } from "../../viewer/blocks/cameras/cameraViews.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { drawingOf, tunnelRing, tunnelTube } from "../creator/findDrawing.ts";
import { CAMERA_SIDES_NAME, showCameraCones } from "../scene/cameraDrawing.ts";
import { MOD_COLOR } from "../scene/modColors.ts";
import { outlinePass } from "../scene/scene3d.ts";
import { windowState } from "../window/windowState.ts";
import { boxColorOf, editedCamera, isTunnel, selectedPlacements } from "./modElements.ts";
import { modState } from "./modState.ts";

export function outlineCopy(): void {
  if (windowState.environment !== "create") {
    return;
  }
  const drawings = modState.copySelection.flatMap((id) => (isTunnel(id) ? [tunnelRing(id), tunnelTube(id)] : [drawingOf(id)]));
  outlinePass.selectedObjects = drawings.flatMap((drawing) => (drawing === undefined ? [] : outlinedMeshes(drawing)));
  const color = outlineColor(selectedPlacements());
  outlinePass.visibleEdgeColor.setHex(color);
  outlinePass.hiddenEdgeColor.setHex(color);
  modState.modDocument?.placements.filter(hasCameras).forEach(showCones);
}

/** The see-through sides of what a camera sees get no outline. */
function outlinedMeshes(drawing: THREE.Object3D): readonly THREE.Object3D[] {
  const meshes: THREE.Object3D[] = [];
  drawing.traverse((node) => {
    if (node instanceof THREE.Mesh && node.name !== CAMERA_SIDES_NAME) {
      meshes.push(node);
    }
  });
  return meshes;
}

/** A box with its own colour, such as a region, keeps it when it is selected alone. */
function outlineColor(selection: readonly ModPlacement[]): number {
  const [only, ...others] = selection;
  const ownColor = only === undefined || others.length > 0 ? null : boxColorOf(only);
  return ownColor === null ? MOD_COLOR : new THREE.Color(ownColor).getHex();
}

/** A selected camera shows everything that it sees. The other cameras only show which way they look. */
function showCones(placement: ModPlacement): void {
  const drawing = drawingOf(placement.id);
  if (drawing === undefined) {
    return;
  }
  const edited = placement.id === modState.selectedCopy ? editedCamera(placement) : null;
  const allViews = modState.copySelection.includes(placement.id) ? cameraViewsOf(placement) : [];
  showCameraCones(drawing, edited === null ? allViews : [edited.view]);
}
