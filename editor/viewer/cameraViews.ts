/**
 * Every camera the editor draws, seen the same way (the same for every camera): a
 * Camera's one view, and the two of an intro or return camera (its start and its end). Each stands somewhere and looks at a point, in the
 * mod's frame; the window draws, moves, turns and looks through any of them with this (editor/renderer/cameraDrawing.ts).
 */

import { cameraAimOf, isCamera, withCameraAim, type AimPart, type CameraAim } from "./cameraBlock.ts";
import { introCamerasOf, isMovingCamera, showsIntroView, withIntroCameras, type ModDocument, type ModPlacement, type Vec3 } from "./modDocument.ts";

/** One view of a placement: a Camera's own ("shot"), an intro or return camera's start or end. */
export type CameraView = "shot" | "start" | "end";

/** Whether a placement is drawn as one or more cameras. */
export function hasCameras(placement: Pick<ModPlacement, "assetKey">): boolean {
  return isCamera(placement) || isMovingCamera(placement);
}

/** The views of a placement (none: it is no camera, or a return camera that shows the intro's). */
export function cameraViewsOf(placement: Pick<ModPlacement, "assetKey" | "sameAsIntro">): readonly CameraView[] {
  return isCamera(placement) ? ["shot"] : isMovingCamera(placement) && !showsIntroView(placement) ? ["start", "end"] : [];
}

/** Where a view of a placement stands and looks (undefined: it has no such view). */
export function cameraViewAim(placement: ModPlacement, view: CameraView): CameraAim | undefined {
  if (!cameraViewsOf(placement).includes(view)) {
    return undefined;
  }
  if (view === "shot") {
    return cameraAimOf(placement);
  }
  const { camera, target } = introCamerasOf(placement)[view];
  const world = (offset: Vec3): Vec3 => [placement.position[0] + offset[0], placement.position[1] + offset[1], placement.position[2] + offset[2]];
  return { camera: world(camera), lookAt: world(target) };
}

/** The document with a view of the placement `id` standing and looking as `aim` says (what it leaves out stays). */
export function withCameraViewAim(document: ModDocument, id: string, view: CameraView, aim: Partial<CameraAim>): ModDocument {
  const placement = document.placements.find((candidate) => candidate.id === id);
  const old = placement === undefined ? undefined : cameraViewAim(placement, view);
  if (placement === undefined || old === undefined) {
    return document;
  }
  if (view === "shot") {
    return withCameraAim(document, id, aim);
  }
  const { camera, lookAt } = { ...old, ...aim };
  const offset = (at: Vec3): Vec3 => [at[0] - placement.position[0], at[1] - placement.position[1], at[2] - placement.position[2]];
  return withIntroCameras(document, id, { ...introCamerasOf(placement), [view]: { camera: offset(camera), target: offset(lookAt) } });
}

/** The document with one part of a view moved to `position` (the other stays where it is). */
export function withCameraPartMoved(document: ModDocument, id: string, view: CameraView, part: AimPart, position: Vec3): ModDocument {
  return withCameraViewAim(document, id, view, part === "camera" ? { camera: position } : { lookAt: position });
}

/** How far a camera stands from what it looks at, and how many degrees it looks down (up: negative). */
export function aimReach({ camera, lookAt }: CameraAim): { readonly distance: number; readonly down: number } {
  const [dx, dy, dz] = [camera[0] - lookAt[0], camera[1] - lookAt[1], camera[2] - lookAt[2]];
  return { distance: Math.hypot(dx, dy, dz), down: (Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI };
}
