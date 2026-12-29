/**
 * Reads a camera that does not move: the one of a scene, or the one of a copied camera zone.
 */

import type { JsonValue } from "../../formats/json.ts";
import { requireJsonObject } from "../../formats/readJson.ts";
import type { NpcScene, SceneCamera } from "../characterTypes.ts";
import { readOptionalBoolean, requireNumber, requireVector } from "./readField.ts";

/** The longest scene, in frames: one minute. The player can do nothing during a scene. */
const SCENE_FRAMES_MAX = 3600;
const CAMERA_DISTANCE_MAX = 1000;
/** Right above its point, a camera has no side: the game could not turn it. */
const CAMERA_HEIGHT_ANGLE_MAX = 89;

/** The scene that a conversation ends with. */
export function readNpcScene(value: JsonValue, where: string): NpcScene {
  const scene = requireJsonObject(value, where, 'an object { "waitFrames", "camera": { "lookAt", "angleH", "angleV", "distance" } }');
  const waitFrames = requireNumber(scene, "waitFrames", where);
  if (!Number.isInteger(waitFrames) || waitFrames < 1 || waitFrames > SCENE_FRAMES_MAX) {
    throw new Error(`${where}.waitFrames must be a whole number from 1 to ${SCENE_FRAMES_MAX} (60 a second).`);
  }
  return { waitFrames, playsOnce: readOptionalBoolean(scene, "playsOnce", where), camera: readFixedCamera(scene["camera"], `${where}.camera`) };
}

export function readFixedCamera(value: JsonValue | undefined, where: string): SceneCamera {
  const camera = requireJsonObject(value, where, 'an object { "lookAt", "angleH", "angleV", "distance" }');
  const angleV = requireNumber(camera, "angleV", where);
  if (Math.abs(angleV) > CAMERA_HEIGHT_ANGLE_MAX) {
    throw new Error(`${where}.angleV must be from -${CAMERA_HEIGHT_ANGLE_MAX} to ${CAMERA_HEIGHT_ANGLE_MAX} degrees.`);
  }
  const distance = requireNumber(camera, "distance", where);
  if (distance <= 0 || distance > CAMERA_DISTANCE_MAX) {
    throw new Error(`${where}.distance must be more than 0 and at most ${CAMERA_DISTANCE_MAX} metres.`);
  }
  return { lookAt: requireVector(camera, "lookAt", where), angleH: requireNumber(camera, "angleH", where), angleV, distance };
}
