/**
 * The views of the cameras of a mod. A Camera has one view, and the intro and return cameras have two: their start and
 * their end.
 *
 * The window draws, moves and turns every view with these functions, whatever the camera is.
 */

import { stepBetween, type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { placementWithId } from "../../document/placementList.ts";
import type { CameraAim } from "./cameraAngles.ts";
import { type AimPart, cameraAimOf, isCamera, withCameraAim } from "./cameraBlock.ts";
import { introCamerasOf, isMovingCamera, showsIntroView, withIntroCameras } from "./movingCameras.ts";

/** "shot" is the only view of a Camera. */
export type CameraViewName = "shot" | "start" | "end";

export function hasCameras(placement: Pick<ModPlacement, "assetKey">): boolean {
  return isCamera(placement) || isMovingCamera(placement);
}

/** Empty for an element that is not a camera, and for a return camera that shows the views of the intro camera. */
export function cameraViewsOf(placement: Pick<ModPlacement, "assetKey" | "sameAsIntro">): readonly CameraViewName[] {
  if (isCamera(placement)) {
    return ["shot"];
  }
  return isMovingCamera(placement) && !showsIntroView(placement) ? ["start", "end"] : [];
}

/** Where the camera of a view is, and where it looks. Undefined when the element has no such view. */
export function cameraViewAim(placement: ModPlacement, view: CameraViewName): CameraAim | undefined {
  if (!cameraViewsOf(placement).includes(view)) {
    return undefined;
  }
  if (view === "shot") {
    return cameraAimOf(placement);
  }
  const { camera, target } = introCamerasOf(placement)[view];
  const inMod = (offset: Vector3): Vector3 => vectorFrom((axis) => placement.position[axis] + offset[axis]);
  return { camera: inMod(camera), lookAt: inMod(target) };
}

/** The mod with the camera of a view moved, or looking at another point. */
export function withCameraViewAim(document: ModDocument, id: string, view: CameraViewName, change: Partial<CameraAim>): ModDocument {
  const placement = placementWithId(document, id);
  const old = placement === undefined ? undefined : cameraViewAim(placement, view);
  if (placement === undefined || old === undefined) {
    return document;
  }
  if (view === "shot") {
    return withCameraAim(document, id, change);
  }
  const { camera, lookAt } = { ...old, ...change };
  const { position } = placement;
  return withIntroCameras(document, id, {
    ...introCamerasOf(placement),
    [view]: { camera: stepBetween(position, camera), target: stepBetween(position, lookAt) },
  });
}

/** The mod with a part of a view moved. The other part stays where it is. */
export function withCameraPartMoved(document: ModDocument, id: string, view: CameraViewName, part: AimPart, position: Vector3): ModDocument {
  return withCameraViewAim(document, id, view, { [part]: position });
}
