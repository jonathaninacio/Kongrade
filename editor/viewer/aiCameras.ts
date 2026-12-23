/**
 * Cameras for the AI, as the window offers them: a Camera's Properties and the two views of the intro and return cameras (what they show:
 * set_camera), and the camera a script or a conversation shows (the Script environment's Camera card, the Dialogue tab's
 * Scene: set_script and set_npc_texts, the same setting: editor/viewer/scriptCamera.ts). The refusals name what is wrong.
 */

import { CAMERA_DISTANCE_LIMITS, isCamera, readLookAt, withCameraName, type CameraAim } from "./cameraBlock.ts";
import { aimReach, cameraViewAim, cameraViewsOf, withCameraViewAim, type CameraView } from "./cameraViews.ts";
import {
  INTRO_DURATION_LIMITS,
  introCamerasOf,
  isMovingCamera,
  isReturnCamera,
  showsIntroView,
  withIntroCameras,
  withReturnCameraSame,
  type ModDocument,
  type ModPlacement,
} from "./modDocument.ts";
import { newSceneShot, usersOfCamera } from "./scriptCamera.ts";
import { readSceneShot, type SceneShot } from "./sceneShot.ts";

const rounded = (value: number): number => Math.round(value * 100) / 100;

function aimView(aim: CameraAim): object {
  const { distance, down } = aimReach(aim);
  return { position: aim.camera.map(rounded), looksAt: aim.lookAt.map(rounded), distance: rounded(distance), looksDown: Math.round(down) };
}

/**
 * What describe_mod says of a Camera (what it shows, who uses it) or of the intro or return camera (its start, its end and
 * how long it goes; for the return camera, whether it shows the intro's view: it then has none of its own).
 */
export function cameraView(document: ModDocument, placement: ModPlacement): object {
  const views = cameraViewsOf(placement).flatMap((view) => {
    const aim = cameraViewAim(placement, view);
    return aim === undefined ? [] : [[view, aimView(aim)] as const];
  });
  return isCamera(placement)
    ? { ...views[0]?.[1], usedBy: usersOfCamera(document, placement.id).map((user) => ({ id: user.id, name: user.label })) }
    : {
        ...(isReturnCamera(placement) ? { sameAsIntro: showsIntroView(placement) } : {}),
        ...Object.fromEntries(views),
        ...(views.length === 0 ? {} : { duration: introCamerasOf(placement).duration }),
      };
}

/**
 * The document with a camera's Properties changed: `position` and `looksAt` (points of the mod; the one not given stays
 * where it is), and a Camera's `name` ("" gives back its automatic one). For the intro and return cameras: `view`, start
 * or end, says which of the two; `duration`, how long it goes from one to the other (the game's steps). For the return
 * camera: `sameAsIntro` (true: it shows the intro's view).
 */
export function withCameraChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>): ModDocument {
  const found = document.placements.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`The mod has no element ${String(id)}.`);
  }
  document = withMovementChanged(document, found, given);
  const placement = document.placements.find((candidate) => candidate.id === id) ?? found;
  if (isMovingCamera(placement) && ["view", "position", "looksAt", "name"].every((name) => given[name] === undefined)) {
    return document;
  }
  if (showsIntroView(placement)) {
    throw new Error(`${placement.label} shows the intro camera's view: give sameAsIntro false to give it its own.`);
  }
  const views = cameraViewsOf(placement);
  if (views.length === 0) {
    throw new Error(`${placement.label} is not a camera (card builtin:Camera, or the sublayer's intro or return camera).`);
  }
  const view: CameraView | undefined = given["view"] === undefined && !isMovingCamera(placement) ? "shot" : views.find((name) => name === given["view"]);
  if (view === undefined) {
    throw new Error(isMovingCamera(placement) ? `view must be start or end: ${placement.label} goes from one to the other.` : `${placement.label} has only one view: give no view.`);
  }
  const old = cameraViewAim(placement, view);
  if (old === undefined) {
    return document;
  }
  const aim: CameraAim = {
    camera: given["position"] === undefined ? old.camera : readLookAt(given["position"], "position"),
    lookAt: given["looksAt"] === undefined ? old.lookAt : readLookAt(given["looksAt"], "looksAt"),
  };
  const [low, high] = CAMERA_DISTANCE_LIMITS;
  const { distance } = aimReach(aim);
  if (distance < low || distance > high) {
    throw new Error(`The camera must stand ${low} to ${high} metres from what it looks at (it would be ${rounded(distance)}).`);
  }
  const aimed = withCameraViewAim(document, placement.id, view, aim);
  if (given["name"] === undefined) {
    return aimed;
  }
  if (!isCamera(placement) || typeof given["name"] !== "string") {
    throw new Error(isCamera(placement) ? "name must be a text." : `${placement.label} keeps its name.`);
  }
  return withCameraName(aimed, placement.id, given["name"]);
}

/** The document with what only the intro and return cameras have changed: `sameAsIntro`, then `duration`. */
function withMovementChanged(document: ModDocument, placement: ModPlacement, given: Readonly<Record<string, unknown>>): ModDocument {
  const { sameAsIntro: same, duration } = given;
  let changed = document;
  if (same !== undefined) {
    if (!isReturnCamera(placement) || typeof same !== "boolean") {
      throw new Error(isReturnCamera(placement) ? "sameAsIntro must be true or false." : `sameAsIntro is the return camera's: ${placement.label} is not one.`);
    }
    changed = withReturnCameraSame(changed, placement.id, same);
  }
  if (duration !== undefined) {
    const now = changed.placements.find((candidate) => candidate.id === placement.id) ?? placement;
    const [low, high] = INTRO_DURATION_LIMITS;
    if (!isMovingCamera(now) || showsIntroView(now)) {
      throw new Error(isMovingCamera(now) ? `${now.label} shows the intro camera's view: give sameAsIntro false to give it its own.` : `duration is the intro and return cameras': ${now.label} does not move.`);
    }
    if (typeof duration !== "number" || !Number.isInteger(duration) || duration < low || duration > high) {
      throw new Error(`duration must be a whole number of steps from ${low} to ${high}.`);
    }
    changed = withIntroCameras(changed, placement.id, { ...introCamerasOf(now), duration });
  }
  return changed;
}

/**
 * The camera a script or a conversation shows, changed by the settings given (the others stay; a new one starts as the
 * window's: the mod's first Camera, back 3 seconds after the script).
 */
export function changedShot(document: ModDocument, current: SceneShot | null, given: unknown, where: string): SceneShot {
  if (typeof given !== "object" || given === null || Array.isArray(given)) {
    throw new Error(`${where} must be an object { camera, back, later, time }.`);
  }
  const read = readSceneShot({ ...(current ?? newSceneShot(document)), ...given }, where);
  if (read.camera !== "" && !document.placements.some((placement) => placement.id === read.camera && isCamera(placement))) {
    throw new Error(`${where}.camera must be the id of a Camera of the mod (card builtin:Camera), or "" for none chosen yet.`);
  }
  return read;
}
