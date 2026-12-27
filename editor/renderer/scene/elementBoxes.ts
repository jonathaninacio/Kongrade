/**
 * The box around each element that is drawn in the view, for the selection of several elements with the mouse.
 */

import * as THREE from "three";
import { isDistantView } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { ScreenCorner } from "../../viewer/screen/selectionBox.ts";
import { isTunnel } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { bakedDrawingOf, drawingOf, tunnelRing, tunnelTube } from "../creator/findDrawing.ts";
import { modelInstances } from "../map/modelInstances.ts";
import { isShapeGround } from "../map/shapeGround.ts";
import { windowState } from "../window/windowState.ts";
import { markerObjects, pickTargets, shownInView } from "./drawnElements.ts";
import { isDrawn } from "./outline.ts";
import { camera, modeGroups, renderer } from "./scene3d.ts";

/** The 8 corners of a box, where the screen shows them. */
export function screenCorners({ min, max }: THREE.Box3): readonly ScreenCorner[] {
  const bounds = renderer.domElement.getBoundingClientRect();
  const corners = [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z))));
  return corners.map((corner) => {
    const isInFront = corner.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
    const { x, y } = corner.project(camera);
    return { x: bounds.left + ((x + 1) / 2) * bounds.width, y: bounds.top + ((1 - y) / 2) * bounds.height, inFront: isInFront };
  });
}

/** The box of each element and tunnel of the mod. */
export function modBoxes(): ReadonlyMap<string, THREE.Box3> {
  const mod = modState.modDocument;
  const ids = [...(mod?.placements.map(({ id }) => id) ?? []), ...(mod?.kind === "sublayer" ? ["arrival", "exit"] : [])];
  return new Map(ids.map((id) => [id, boxOfDrawings(id)] as const).filter(([, box]) => !box.isEmpty()));
}

function boxOfDrawings(id: string): THREE.Box3 {
  const drawings = isTunnel(id) ? [tunnelRing(id), tunnelTube(id)] : [drawingOf(id), bakedDrawingOf(id)];
  const box = new THREE.Box3();
  for (const drawing of drawings) {
    if (drawing !== undefined && isDrawn(drawing) && shownInView(drawing)) {
      drawing.updateMatrixWorld(true);
      box.expandByObject(drawing);
    }
  }
  return box;
}

/** The box of each element of the map that the current mode shows. */
export function mapBoxes(): ReadonlyMap<SceneObject, THREE.Box3> {
  const boxes = new Map<SceneObject, THREE.Box3>();
  const group = modeGroups[windowState.currentMode];
  group.updateMatrixWorld(true);
  group.traverse((node) => {
    if (!isDrawn(node) || !shownInView(node) || isShapeGround(node)) {
      return;
    }
    for (const { element, box } of elementsOf(node)) {
      if (!box.isEmpty() && (windowState.skyShown || !isDistantView(element))) {
        boxes.set(element, (boxes.get(element) ?? new THREE.Box3()).union(box));
      }
    }
  });
  return boxes;
}

interface BoxedElement {
  readonly element: SceneObject;
  readonly box: THREE.Box3;
}

/** The elements that one drawing shows. The elements with the same model share one drawing. */
function elementsOf(node: THREE.Object3D): readonly BoxedElement[] {
  if (node instanceof THREE.InstancedMesh) {
    const elements = markerObjects.get(node) ?? modelInstances.get(node) ?? [];
    return elements.map((element, index) => ({ element, box: boxOfInstance(node, index) }));
  }
  const element = pickTargets.get(node);
  return element === undefined ? [] : [{ element, box: new THREE.Box3().setFromObject(node) }];
}

function boxOfInstance(mesh: THREE.InstancedMesh, index: number): THREE.Box3 {
  if (mesh.geometry.boundingBox === null) {
    mesh.geometry.computeBoundingBox();
  }
  const place = new THREE.Matrix4();
  mesh.getMatrixAt(index, place);
  return (mesh.geometry.boundingBox ?? new THREE.Box3()).clone().applyMatrix4(place.premultiply(mesh.matrixWorld));
}
