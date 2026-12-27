/** The cameras of a sublayer: they turn with it, and its intro shows what its author chose. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { BnzonOperation, CopyObjectOperation, FieldChange } from "../../core/bnzon/bnzonTypes.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { placeSublayer } from "../../core/bnzon/placeSublayer.ts";
import { floorAboveOf } from "../../core/bnzon/sublayer/floorAbove.ts";
import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { type BymlValue, isBymlArray } from "../../core/formats/byml/bymlTypes.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { patchWith } from "../support/jsonQuery.ts";
import { present } from "../support/present.ts";
import { COPY, modatoryText, sublayerText } from "../support/sublayerTexts.ts";

const LANDING_CAMERA = "Links.FloorIntroCamera.0";
/** This camera plays when the player comes back to the checkpoint from a save. */
const RETURN_CAMERA = "Links.LevelIntroCamera.0";
const PLACE = { X: 5, Y: -20, Z: 3 };
const RAIL_CAMERA = "KeyMoveCameraRailMove";
/** A camera that goes over the sublayer, and keeps looking at the same point. */
const RAIL = {
  keys: [
    { camera: { X: 0, Y: 10, Z: 40 }, target: { X: 0, Y: 10, Z: 0 } },
    { camera: { X: 0, Y: 40, Z: -60 }, target: { X: 0, Y: 10, Z: 0 } },
  ],
  duration: 600,
};

const readSublayer = (changes: JsonObject, operations: readonly JsonValue[] = []): BnzonPatch => parseBnzon(sublayerText(operations, changes));

/** The operations of a sublayer put under the exit of the first mod. */
function placedOperations(changes: JsonObject): readonly BnzonOperation[] {
  const above = present(floorAboveOf(parseBnzon(modatoryText())));
  return placeSublayer(readSublayer(changes), above, true).patch.operations;
}

/** The copy of an object of the game that a sublayer makes, by its seed. */
function copyIn(operations: readonly BnzonOperation[], idSeed: string): CopyObjectOperation {
  const copy = operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === idSeed);
  assert.ok(copy?.operation === "copyObject", `no copy "${idSeed}"`);
  return copy;
}

const introOf = (changes: JsonObject): CopyObjectOperation => copyIn(placedOperations(changes), "sublayer/floor-intro");
const valueIn = (changes: readonly FieldChange[] | undefined, path: string): BymlValue | undefined =>
  changes?.find(({ field }) => field.join(".") === path)?.value;
const fieldsIn = (changes: readonly FieldChange[] | undefined): string[] => (changes ?? []).map(({ field }) => field.join("."));

/** The identifiers in the rail of a camera. */
function idsOfRail(intro: CopyObjectOperation, camera: string): string[] {
  const rail = valueIn(intro.set, `${camera}.Links.LookAtRail`);
  assert.ok(isBymlArray(rail) && rail.items.length === 1);
  return JSON.stringify(encodeTaggedValue(rail)).match(/[0-9a-f]{8}-[0-9a-f-]{27}/g) ?? [];
}

test("the camera of a script and the camera of a conversation turn with the sublayer: they show the same thing", () => {
  const above = {
    map: "RaceLevelStage",
    scenario: 3,
    scenarios: [3],
    floor: 1100,
    floorIndex: 1,
    exit: { position: [100, -27, 50], direction: 90, radius: 15 },
    bottom: -600,
    worldBorder: 130,
    fogZones: [],
  } as const;
  const camera = { lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 300, angleV: 15, distance: 25 };
  const zone = { ...COPY, fromMap: "LakeLevelStage", fromList: "AreaList", idSeed: "script/s/camera-zone", camera };
  const npc = {
    operation: "addTalkingNpc",
    fromMap: "BranchLevelStage",
    copyOf: "npc",
    idSeed: "p2/npc",
    moveTo: { X: 0, Y: 0, Z: 0 },
    talk: "message",
    line: "Look!",
    scene: { waitFrames: 60, camera },
  };
  const { operations } = placeSublayer(readSublayer({}, [zone, npc]), above, true).patch;
  const talking = operations.find((operation) => operation.operation === "addTalkingNpc");
  // The point (1, 2, 3) turns by 90° and moves with the sublayer. The side where the camera stands turns as much.
  const there = { lookAt: [103, -598, 49], angleH: 30, angleV: 15, distance: 25 };
  assert.deepEqual(copyIn(operations, "script/s/camera-zone").camera, there);
  assert.ok(talking?.operation === "addTalkingNpc");
  assert.deepEqual(talking.scene?.camera, there);
});

test("the intro camera moves what the landing shows, and what the return to the checkpoint shows", () => {
  const plain = fieldsIn(introOf({}).set);
  assert.ok(!plain.includes(`${LANDING_CAMERA}.Translate`), "without an intro camera, it stays where the game has it");
  const moved = fieldsIn(introOf({ introCamera: { position: PLACE } }).set);
  assert.ok(moved.includes(`${LANDING_CAMERA}.Translate`) && moved.includes(`${RETURN_CAMERA}.Translate`));
  assert.throws(() => readSublayer({ introCamera: 4 }), /patch\.introCamera must be an object/);
});

test("the landing does not wait for a saved switch: it would never come, and the intro would never play", () => {
  const landing = copyIn(placedOperations({ introCamera: { position: PLACE } }), "sublayer/landing");
  assert.ok(landing.remove.some((field) => field.join(".") === "Links.SwitchSaveAppear"));
});

test("the framing of the intro camera goes to the copy of the intro", () => {
  const cameraSet = { [LANDING_CAMERA]: { "Param.Poser.AngleV": { $f32: 60 }, "Param.MaxStep": { $i32: 1200 } } };
  const framed = introOf({ introCamera: { position: PLACE, cameraSet } });
  assert.deepEqual(fieldsIn(framed.cameraSet?.get(LANDING_CAMERA)), ["Param.Poser.AngleV", "Param.MaxStep"]);
  assert.equal(introOf({ introCamera: { position: PLACE } }).cameraSet?.size ?? 0, 0);
});

test("an intro camera can change other fields of the intro, and load what they need", () => {
  const introCamera = {
    position: PLACE,
    set: { [`${LANDING_CAMERA}.ObjectName`]: RAIL_CAMERA },
    preload: [`Pack/Actor/${RAIL_CAMERA}.pack`],
  };
  const operations = placedOperations({ introCamera });
  assert.equal(valueIn(copyIn(operations, "sublayer/floor-intro").set, `${LANDING_CAMERA}.ObjectName`), RAIL_CAMERA);
  assert.deepEqual(preloadedBy(operations), ["Pack/Actor/FloorIntroCamera.pack", `Pack/Actor/${RAIL_CAMERA}.pack`]);
  assert.throws(() => readSublayer({ introCamera: { ...introCamera, preload: ["../x"] } }), /must be a list of "Pack\/Actor/);
  assert.throws(() => readSublayer({ introCamera: { ...introCamera, set: 3 } }), /introCamera\.set must be an object/);
});

/** The files that the operations have the game load with the map. */
function preloadedBy(operations: readonly BnzonOperation[]): readonly string[] {
  const preload = operations.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries");
  return preload.entries;
}

test("an intro camera with a rail becomes the rail camera of the game", () => {
  const introCamera = { position: { X: 0, Y: 10, Z: 0 }, rail: RAIL };
  const operations = placedOperations({ introCamera });
  const intro = copyIn(operations, "sublayer/floor-intro");
  assert.equal(valueIn(intro.set, `${LANDING_CAMERA}.ObjectName`), RAIL_CAMERA);
  assert.deepEqual(intro.cameraFrom?.get(LANDING_CAMERA), { map: "MeltLevelStage", objectId: "8719cc9e-4cec-4ce8-82f1-89aecff38a13" });
  assert.deepEqual(fieldsIn(intro.cameraSet?.get(LANDING_CAMERA)), ["Param.MaxStep", "Param.Poser.PointList"]);
  assert.ok(preloadedBy(operations).includes(`Pack/Actor/${RAIL_CAMERA}.pack`));
  const oneKey = { ...introCamera, rail: { ...RAIL, keys: RAIL.keys.slice(0, 1) } };
  assert.throws(() => readSublayer({ introCamera: oneKey }), /2 to 16 keys/);
});

test("the return to the checkpoint shows the same rail as the intro, with identifiers of its own", () => {
  const intro = introOf({ introCamera: { position: { X: 0, Y: 10, Z: 0 }, rail: RAIL } });
  assert.equal(valueIn(intro.set, `${RETURN_CAMERA}.ObjectName`), RAIL_CAMERA);
  assert.deepEqual(intro.cameraFrom?.get(RETURN_CAMERA), intro.cameraFrom?.get(LANDING_CAMERA));
  assert.deepEqual(intro.cameraSet?.get(RETURN_CAMERA), intro.cameraSet?.get(LANDING_CAMERA));
  const [landingIds, returnIds] = [idsOfRail(intro, LANDING_CAMERA), idsOfRail(intro, RETURN_CAMERA)];
  assert.ok(landingIds.length > 0 && returnIds.length === landingIds.length);
  assert.ok(returnIds.every((id) => !landingIds.includes(id)));
});

test("a return camera has its own rail, and the landing keeps the rail of the intro", () => {
  const introCamera = { position: { X: 0, Y: 10, Z: 0 }, rail: RAIL };
  const returnCamera = { position: { X: 0, Y: 5, Z: 0 }, rail: { ...RAIL, duration: 90 } };
  const same = introOf({ introCamera });
  const apart = introOf({ introCamera, returnCamera });
  assert.deepEqual(apart.cameraSet?.get(LANDING_CAMERA), same.cameraSet?.get(LANDING_CAMERA));
  assert.notDeepEqual(valueIn(apart.cameraSet?.get(RETURN_CAMERA), "Param.MaxStep"), valueIn(apart.cameraSet?.get(LANDING_CAMERA), "Param.MaxStep"));
});

test("a return camera needs a rail, and only a sublayer has one", () => {
  assert.throws(() => readSublayer({ returnCamera: { position: { X: 0, Y: 0, Z: 0 } } }), /patch\.returnCamera\.rail must be an object/);
  assert.throws(() => parseBnzon(patchWith(modatoryText(), ["returnCamera"], {})), /patch\.returnCamera is a sublayer's/);
});
