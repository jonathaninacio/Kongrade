/**
 * Changes a camera for the AI: a Camera of the mod, or the intro or return camera of a sublayer.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, oneOf, ownFieldsOf, readThreeNumbers, readYesOrNo, textUpTo, wholeNumberIn } from "../../../core/formats/jsonReaders.ts";
import { aimReach, CAMERA_DISTANCE_LIMITS, type CameraAim } from "../blocks/cameras/cameraAngles.ts";
import { CAMERA_NAME_MAX, isCamera, withCameraName } from "../blocks/cameras/cameraBlock.ts";
import { cameraViewAim, type CameraViewName, hasCameras, withCameraViewAim } from "../blocks/cameras/cameraViews.ts";
import {
  INTRO_DURATION_LIMITS,
  introCamerasOf,
  isMovingCamera,
  isReturnCamera,
  showsIntroView,
  withIntroCameras,
  withReturnCameraSame,
} from "../blocks/cameras/movingCameras.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { elementOf, elementOfKind } from "./elements.ts";

/** The two views of the intro and return cameras. */
const MOVING_VIEWS = ["start", "end"] as const satisfies readonly CameraViewName[];

/** One change of a camera. `camera` is the camera as the changes before this one left it. */
type CameraChange = (document: ModDocument, camera: ModPlacement, given: JsonFields) => ModDocument;

/**
 * The return camera only has a view and a duration of its own when it does not show the view of the intro, so this
 * comes first.
 */
const CHANGES: readonly CameraChange[] = [withSameViewRead, withDurationRead, withAimRead, withNameRead];

export function withCameraChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject): ModDocument {
  const camera = elementOfKind(document, id, hasCameras, "a camera (card builtin:Camera, or the sublayer's intro or return camera)");
  const fields = ownFieldsOf(given);
  return CHANGES.reduce((mod, change) => change(mod, elementOf(mod, camera.id), fields), document);
}

function withSameViewRead(document: ModDocument, camera: ModPlacement, { readIfGiven }: JsonFields): ModDocument {
  const isSame = readIfGiven("sameAsIntro", readYesOrNo);
  if (isSame === undefined) {
    return document;
  }
  if (!isReturnCamera(camera)) {
    throw new Error(`sameAsIntro is only for the return camera, and ${camera.label} is not one.`);
  }
  return withReturnCameraSame(document, camera.id, isSame);
}

function withDurationRead(document: ModDocument, camera: ModPlacement, { readIfGiven }: JsonFields): ModDocument {
  const duration = readIfGiven("duration", wholeNumberIn(INTRO_DURATION_LIMITS));
  if (duration === undefined) {
    return document;
  }
  if (!isMovingCamera(camera)) {
    throw new Error(`duration is only for the intro and return cameras. ${camera.label} does not move.`);
  }
  refuseViewOfIntro(camera);
  return withIntroCameras(document, camera.id, { ...introCamerasOf(camera), duration });
}

function refuseViewOfIntro(camera: ModPlacement): void {
  if (showsIntroView(camera)) {
    throw new Error(`${camera.label} shows the view of the intro camera. To give it a view of its own, give sameAsIntro: false.`);
  }
}

/** Where the camera stands, and what it looks at. The one that is not given stays. */
function withAimRead(document: ModDocument, camera: ModPlacement, fields: JsonFields): ModDocument {
  const position = fields.readIfGiven("position", readThreeNumbers);
  const looksAt = fields.readIfGiven("looksAt", readThreeNumbers);
  const view = readView(camera, fields, position !== undefined || looksAt !== undefined);
  const old = view === undefined ? undefined : cameraViewAim(camera, view);
  if (view === undefined || old === undefined) {
    return document;
  }
  const aim: CameraAim = { camera: position ?? old.camera, lookAt: looksAt ?? old.lookAt };
  const [low, high] = CAMERA_DISTANCE_LIMITS;
  const { distance } = aimReach(aim);
  if (distance < low || distance > high) {
    throw new Error(`The camera must stand ${low} to ${high} metres from what it looks at (it would be ${distance.toFixed(2)}).`);
  }
  return withCameraViewAim(document, camera.id, view, aim);
}

/**
 * The view that changes. The intro and the return camera go from one view to another, so the AI says which one.
 * Undefined when no view changes.
 */
function readView(camera: ModPlacement, { readIfGiven }: JsonFields, isAimed: boolean): CameraViewName | undefined {
  const view = readIfGiven("view", oneOf(MOVING_VIEWS));
  if (!isMovingCamera(camera)) {
    if (view !== undefined) {
      throw new Error(`${camera.label} has only one view: give no view.`);
    }
    return isAimed ? "shot" : undefined;
  }
  if (view === undefined && !isAimed) {
    return undefined;
  }
  refuseViewOfIntro(camera);
  if (view === undefined) {
    throw new Error(`view must be start or end: ${camera.label} goes from one to the other.`);
  }
  return view;
}

/** An empty name gives a Camera its first name again. */
function withNameRead(document: ModDocument, camera: ModPlacement, { readIfGiven }: JsonFields): ModDocument {
  const name = readIfGiven("name", textUpTo(CAMERA_NAME_MAX));
  if (name === undefined) {
    return document;
  }
  if (!isCamera(camera)) {
    throw new Error(`${camera.label} keeps its name.`);
  }
  return withCameraName(document, camera.id, name);
}
