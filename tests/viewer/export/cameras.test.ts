/** The cameras of a mod in its patch: the camera of the intro and the camera of the return. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { type JsonObject, parseJson } from "../../../core/formats/json.ts";
import {
  DEFAULT_INTRO_CAMERAS,
  introCamerasOf,
  isIntroCamera,
  isReturnCamera,
  showsIntroView,
  withIntroCamera,
  withIntroCameras,
  withReturnCamera,
  withReturnCameraSame,
} from "../../../editor/viewer/blocks/cameras/movingCameras.ts";
import { withFloorBoxes } from "../../../editor/viewer/blocks/sublayer/floorBoxes.ts";
import type { ModDocument } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../../support/asSaved.ts";
import { assetOf, bareSublayer, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { jsonAt, jsonNumberAt, objectAt, objectsAt, savedWith } from "../../support/jsonQuery.ts";
import { present } from "../../support/present.ts";

test("an intro camera's two cameras go to the patch as its rail camera (offsets made relative to the arrival), saved and read back", async () => {
  const mod = withModInfo(withIntroCamera(withFloorBoxes(bareSublayer())), INFO);
  const camera = present(mod.placements.find(isIntroCamera));
  const introOf = (document: ModDocument): JsonObject =>
    objectAt(parseJson(modPatch(document, assetOf, VERSIONS).text), "introCamera");
  const plain = introOf(mod);
  assert.equal(objectsAt(plain, "rail", "keys").length, 2, "always the rail camera, the game's framing by default");
  assert.equal(jsonAt(plain, "rail", "duration"), 472);
  const framed = withIntroCameras(mod, camera.id, {
    start: { camera: [0, 0, 20], target: [0, 0, 0] },
    end: { camera: [30, 10, 0], target: [5, 0, 0] },
    duration: 1200,
  });
  const rail = introOf(framed);
  /** A point of the last moment of the camera, from the place of the camera's element. */
  const atTheEnd = (point: "camera" | "target"): number[] =>
    ["X", "Y", "Z"].map((axis) => jsonNumberAt(rail, "rail", "keys", 1, point, axis) - jsonNumberAt(rail, "position", axis));
  assert.deepEqual(atTheEnd("camera"), [30, 10, 0]);
  assert.deepEqual(atTheEnd("target"), [5, 0, 0]);
  assert.equal(jsonAt(rail, "rail", "duration"), 1200);
  assert.ok(parseBnzon(modPatch(framed, assetOf, VERSIONS).text).introRail !== undefined);
  const reread = readModDocument(asSaved(framed), "d");
  assert.equal(introCamerasOf(present(reread.placements.find(isIntroCamera))).duration, 1200);
  // A session of before has one line for the framing. It is read as two cameras on this line.
  const old = savedWith(mod, camera.id, ["introFraming"], { angleH: 90, angleV: 0, startDistance: 20, endDistance: 80, duration: 360 });
  const converted = introCamerasOf(present(readModDocument(old, "d").placements.find(isIntroCamera)));
  assert.ok(Math.abs(converted.end.camera[0] - 80) < 1e-9 && Math.abs(converted.end.camera[2]) < 1e-9);
  assert.equal(present(withIntroCameras(framed, camera.id, DEFAULT_INTRO_CAMERAS).placements.find(isIntroCamera)).introCameras, undefined);
});

test("a return camera is written only when it shows a view of its own, and saved and read back either way", async () => {
  const intro = {
    start: { camera: [0, 0, 20] as const, target: [0, 0, 0] as const },
    end: { camera: [30, 10, 0] as const, target: [5, 0, 0] as const },
    duration: 1200,
  };
  const base = withIntroCamera(withFloorBoxes(bareSublayer()));
  const mod = withModInfo(withReturnCamera(withIntroCameras(base, present(base.placements.find(isIntroCamera)).id, intro)), INFO);
  const back = present(mod.placements.find(isReturnCamera));
  const headerOf = (document: ModDocument): JsonObject => objectAt(parseJson(modPatch(document, assetOf, VERSIONS).text));
  assert.ok(showsIntroView(back) && back.pinned, "at first the intro's view, as in the mods made before it");
  assert.equal(headerOf(mod)["returnCamera"], undefined);
  // Its own view starts as a copy of the one of the intro. Then it changes alone.
  const own = withReturnCameraSame(mod, back.id, false);
  assert.deepEqual(introCamerasOf(present(own.placements.find(isReturnCamera))), intro);
  assert.deepEqual(headerOf(own)["returnCamera"], headerOf(own)["introCamera"]);
  const shorter = withIntroCameras(own, back.id, { ...intro, duration: 90 });
  assert.equal(jsonAt(headerOf(shorter), "returnCamera", "rail", "duration"), 90);
  assert.equal(jsonAt(headerOf(shorter), "introCamera", "rail", "duration"), 1200);
  assert.equal(parseBnzon(modPatch(shorter, assetOf, VERSIONS).text).returnRail?.duration, 90);
  // The box is ticked again, then not. Its own view comes back.
  const same = withReturnCameraSame(shorter, back.id, true);
  assert.equal(headerOf(same)["returnCamera"], undefined);
  const reread = readModDocument(asSaved(same), "d");
  assert.ok(showsIntroView(present(reread.placements.find(isReturnCamera))));
  assert.equal(introCamerasOf(present(withReturnCameraSame(reread, back.id, false).placements.find(isReturnCamera))).duration, 90);
});
