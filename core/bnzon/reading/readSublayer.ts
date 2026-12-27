/**
 * Reads what only the patch of a sublayer says: its tunnels, the boxes of its floor, its intro, and its mood.
 */

import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonList, requireJsonObject } from "../../formats/readJson.ts";
import type { PatchEnvEffect, PatchEnvironment } from "../moodTypes.ts";
import type { IntroRail, PatchFloorBox, PatchFloorBoxes, PatchTunnel, SublayerSettings } from "../patchTypes.ts";
import { readCameraSet } from "./readCopy.ts";
import { ifGiven, readChanges, readTextList, requireNumber, requirePositive, requirePositiveVector, requireVector } from "./readField.ts";
import { readMoodChanges, requireEnvEffectName, requireMoodName } from "./readMood.ts";

/** How many keys the rail of a camera can have, and how long the camera can follow it, in frames. */
const RAIL_KEYS_LIMITS = [2, 16] as const;
const RAIL_FRAMES_MAX = 36_000;
/** A file that the intro can load ("Pack/Actor/KeyMoveCameraRailMove.pack"). */
const ACTOR_PACK_PATTERN = /^Pack\/Actor\/[A-Za-z0-9_]+\.pack$/;

export function readPatchTunnel(value: JsonValue | undefined, where: string): PatchTunnel {
  const tunnel = requireJsonObject(value, where, 'an object { "position": {X, Y, Z}, "direction": degrees, "radius": number }');
  return {
    position: requireVector(tunnel, "position", where),
    direction: requireNumber(tunnel, "direction", where),
    radius: requirePositive(tunnel, "radius", where),
  };
}

/** The boxes of a sublayer: the first three are given together. The two limits came later, so they can be absent. */
export function readFloorBoxes(json: JsonObject): PatchFloorBoxes | null {
  const always = ["mapBorder", "floorArea", "landing"].filter((key) => json[key] !== undefined);
  const limits = ["worldWall", "deathZone"].filter((key) => json[key] !== undefined);
  if (always.length === 0 && limits.length === 0) {
    return null;
  }
  if (always.length < 3) {
    throw new Error(`A sublayer patch gives its floor boxes together: "mapBorder", "floorArea" and "landing" (it gives ${[...always, ...limits].join(", ")}).`);
  }
  return {
    mapBorder: readFloorBox(json["mapBorder"], "patch.mapBorder"),
    floorArea: readFloorBox(json["floorArea"], "patch.floorArea"),
    landing: readFloorBox(json["landing"], "patch.landing"),
    worldWall: ifGiven(json, "worldWall", (box) => readFloorBox(box, "patch.worldWall")),
    deathZone: ifGiven(json, "deathZone", (box) => readFloorBox(box, "patch.deathZone")),
  };
}

function readFloorBox(value: JsonValue | undefined, where: string): PatchFloorBox {
  const box = requireJsonObject(value, where, 'an object { "position": {X, Y, Z}, "scale": {X, Y, Z} }');
  return { position: requireVector(box, "position", where), scale: requirePositiveVector(box, "scale", where) };
}

/** The intro of a sublayer, its view for a save that starts again there, its mood and its ambient effect. */
export function readSublayerSettings(json: JsonObject): SublayerSettings {
  return {
    ...ifGiven(json, "introCamera", readIntroCamera),
    ...ifGiven(json, "returnCamera", readReturnCamera),
    environment: ifGiven(json, "environment", readEnvironment),
    envEffect: ifGiven(json, "envEffect", (effect): PatchEnvEffect => (effect === "none" ? "none" : requireEnvEffectName(json, "envEffect", "patch"))),
  };
}

function readIntroCamera(value: JsonValue): SublayerSettings {
  const where = "patch.introCamera";
  const camera = requireJsonObject(value, where, 'an object { "position": {X, Y, Z} }');
  return {
    introCamera: requireVector(camera, "position", where),
    introRail: ifGiven(camera, "rail", (rail) => readIntroRail(rail, `${where}.rail`)),
    introCameraSet: ifGiven(camera, "cameraSet", (changes) => readCameraSet(changes, `${where}.cameraSet`)),
    introSet: ifGiven(camera, "set", () => readChanges(camera, "set", where)),
    introPreload: ifGiven(camera, "preload", () => readIntroFiles(camera, where)),
  };
}

function readIntroFiles(camera: JsonObject, where: string): string[] {
  const files = readTextList(camera, "preload", where);
  if (!files.every((file) => ACTOR_PACK_PATTERN.test(file))) {
    throw new Error(`${where}.preload must be a list of "Pack/Actor/<name>.pack".`);
  }
  return files;
}

function readReturnCamera(value: JsonValue): SublayerSettings {
  const where = "patch.returnCamera";
  const camera = requireJsonObject(value, where, 'an object { "position": {X, Y, Z}, "rail": { "keys": [ … ], "duration": steps } }');
  return { returnCamera: requireVector(camera, "position", where), returnRail: readIntroRail(camera["rail"], `${where}.rail`) };
}

function readIntroRail(value: JsonValue | undefined, where: string): IntroRail {
  const shape = 'an object { "keys": [{ "camera": {X, Y, Z}, "target": {X, Y, Z} }], "duration": steps }';
  const rail = requireJsonObject(value, where, shape);
  const keys = requireJsonList(rail["keys"], `${where}.keys`, `a list, as in ${shape}`);
  const [fewest, most] = RAIL_KEYS_LIMITS;
  if (keys.length < fewest || keys.length > most) {
    throw new Error(`${where}.keys must hold ${fewest} to ${most} keys.`);
  }
  const duration = requireNumber(rail, "duration", where);
  if (!Number.isInteger(duration) || duration < 1 || duration > RAIL_FRAMES_MAX) {
    throw new Error(`${where}.duration must be a whole number of steps from 1 to ${RAIL_FRAMES_MAX}.`);
  }
  return {
    keys: keys.map((item, index) => {
      const at = `${where}.keys[${index}]`;
      const key = requireJsonObject(item, at, 'an object { "camera", "target" }');
      return { camera: requireVector(key, "camera", at), target: requireVector(key, "target", at) };
    }),
    duration,
  };
}

function readEnvironment(value: JsonValue): PatchEnvironment {
  const where = "patch.environment";
  const mood = requireJsonObject(value, where, 'an object { "from": "<level>", "profile": "<profile>", "kinds": [ … ] }');
  return { from: requireMoodName(mood, "from", where), profile: requireMoodName(mood, "profile", where), ...readMoodChanges(mood, where) };
}
