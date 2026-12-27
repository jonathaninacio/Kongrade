/**
 * The grip on the point that the selected barrel shoots at, or that the selected camera looks at. The point slides over
 * the ground under the mouse.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isBarrel, withBarrelPartMoved } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { flightOf } from "../../viewer/blocks/barrel/barrelFlight.ts";
import { hasCameras, withCameraPartMoved } from "../../viewer/blocks/cameras/cameraViews.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { createHit } from "../create/elementUnderMouse.ts";
import { editedCamera, placementById, selectedGroup, selectedPlacement } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { drawingOf } from "../creator/findDrawing.ts";
import { updateFollowingLabels } from "../labels/followingLabels.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { placeBarrel, ringGripPoint } from "../scene/barrelDrawing.ts";
import { placeCameras } from "../scene/cameraDrawing.ts";
import { cameraPicture } from "../scene/cameraFrame.ts";
import { aim, raycaster } from "../scene/picking.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { windowState } from "../window/windowState.ts";
import { copyHandleRoot } from "./copyHandles.ts";
import { listenToGrips, makeGrip, sizeGrip } from "./grips.ts";

interface HeldPoint {
  readonly id: string;
  readonly position: Vector3;
  /** Where the grip is drawn. */
  readonly gripPlace: THREE.Vector3;
  readonly withPointAt: (mod: ModDocument, position: Vector3) => ModDocument;
}

const grip = makeGrip();
grip.visible = false;

/** Runs once, when the window opens. */
export function setUpPointGrip(): void {
  copyHandleRoot.add(grip);
  listenToGrips({
    balls: [grip],
    areShown: () => grip.visible,
    grab: () => {
      const point = selectedPoint();
      return point === undefined ? null : (event) => movePoint(point, event);
    },
  });
}

/** The point of the selected element that a grip can move. */
function selectedPoint(): HeldPoint | undefined {
  const placement = selectedPlacement();
  if (placement === undefined) {
    return undefined;
  }
  const { id } = placement;
  if (isBarrel(placement)) {
    const { landing } = flightOf(placement);
    return { id, position: landing, gripPlace: ringGripPoint(landing), withPointAt: (mod, position) => withBarrelPartMoved(mod, id, "landing", position) };
  }
  const camera = editedCamera(placement);
  if (camera === null) {
    return undefined;
  }
  const { lookAt } = camera.aim;
  return {
    id,
    position: lookAt,
    gripPlace: new THREE.Vector3(...lookAt),
    withPointAt: (mod, position) => withCameraPartMoved(mod, id, camera.view, "lookAt", position),
  };
}

/** Shows the grip with the tool "select" only. The tool "move" has its own handles. */
export function placePointGrip(): void {
  const point = selectedPoint();
  grip.visible = windowState.environment === "create" && windowState.currentTool === "select" && point !== undefined && selectedGroup() === null;
  if (point !== undefined) {
    grip.position.copy(point.gripPlace);
    sizePointGrip();
  }
}

export function sizePointGrip(): void {
  if (grip.visible) {
    sizeGrip(grip);
  }
}

function movePoint(point: HeldPoint, event: PointerEvent): void {
  const place = placeUnderMouse(point, event);
  if (modState.modDocument !== null && place !== null) {
    modState.modDocument = point.withPointAt(modState.modDocument, place.toArray());
    redrawAimed(point.id);
    requestRender();
  }
}

/** The place on the ground under the mouse. Over the void, the point stays at its height. */
function placeUnderMouse({ id, position: [, height] }: HeldPoint, event: PointerEvent): THREE.Vector3 | null {
  aim(event);
  const drawing = drawingOf(id);
  // The point must not land on the drawing of its own element.
  if (drawing !== undefined) {
    drawing.visible = false;
  }
  const hit = createHit();
  if (drawing !== undefined) {
    drawing.visible = true;
  }
  const level = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
  return hit?.point ?? raycaster.ray.intersectPlane(level, new THREE.Vector3());
}

/** Draws a barrel or a camera again where the mod says, with its names and its grip. */
export function redrawAimed(id: string): void {
  const placement = placementById(id);
  const drawing = drawingOf(id);
  if (placement === undefined || drawing === undefined) {
    return;
  }
  if (isBarrel(placement)) {
    placeBarrel(drawing, placement);
  } else if (hasCameras(placement)) {
    placeCameras(drawing, placement);
    cameraPicture.show(editedCamera(placement)?.aim ?? null);
  }
  updateFollowingLabels(placement);
  placePointGrip();
  updateLabels();
}
