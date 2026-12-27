/**
 * Reads the scene that the AI gives to a script or to a conversation.
 */

import type { JsonValue } from "../../../core/formats/json.ts";
import { requireJsonObject } from "../../../core/formats/readJson.ts";
import { readSceneShot, type SceneShot } from "../blocks/cameras/sceneShot.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { cameraOfShot, newSceneShot } from "../scripts/sceneOfScript.ts";

/** The settings that are not given stay as they are in `current`, or as in a new scene. */
export function readScene(document: ModDocument, current: SceneShot | null | undefined, given: JsonValue | undefined, where: string): SceneShot {
  const changes = requireJsonObject(given, where, "an object { camera, back, later, time }");
  const shot = readSceneShot({ ...(current ?? newSceneShot(document)), ...changes }, where);
  if (shot.camera !== "" && cameraOfShot(document, shot) === undefined) {
    throw new Error(`${where}.camera must be the id of a Camera of the mod (card builtin:Camera), or "" when none is chosen yet.`);
  }
  return shot;
}
