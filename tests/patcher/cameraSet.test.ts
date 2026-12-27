/**
 * "cameraSet": a patch changes the cameras of an object that it copies, such as the framing of the intro of a floor.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { float32Of, float32Value, hashValue } from "../../core/formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlArray } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { type CopiedObjectCamera, copyCameraTickets } from "../../core/patcher/cameras/cameraTickets.ts";
import { fixedCameraChanges } from "../../core/patcher/cameras/sceneCamera.ts";
import { DataFileStore } from "../../core/patcher/dataFiles.ts";
import { racePatchText } from "../support/madeFiles.ts";
import { present } from "../support/present.ts";

const ticket = (id: string, angleV: number): BymlHash =>
  hashValue([
    ["Id", hashValue([["ObjId", id]])],
    ["Param", hashValue([["Poser", hashValue([["AngleV", float32Value(angleV)], ["StartDistance", float32Value(60)]])]])],
  ]);
const cameraFile = (tickets: BymlHash[]): Uint8Array => writeByml(hashValue([["Tickets", { kind: "array", items: tickets }]]), { version: 7 });

function storeWith(): DataFileStore {
  const files = new Map([
    ["Stage/Component/Camera/LakeLevelStage.CameraParam.byml", cameraFile([ticket("cam-a", -5)])],
    ["Stage/Component/Camera/RaceLevelStage.CameraParam.byml", cameraFile([])],
  ]);
  return new DataFileStore({ has: (path) => files.has(path), readFile: (path) => present(files.get(path)) });
}

const angleOf = (store: DataFileStore, id: string): number => {
  const root = store.getDocument("Stage/Component/Camera/RaceLevelStage.CameraParam.byml", null);
  const tickets = getAtPath(root, ["Tickets"]);
  assert.ok(isBymlArray(tickets));
  const found = tickets.items.find((ticket) => getAtPath(ticket, ["Id", "ObjId"]) === id);
  assert.ok(found !== undefined, id);
  return float32Of(getAtPath(found, ["Param", "Poser", "AngleV"])) ?? Number.NaN;
};

const copied: CopiedObjectCamera = { originalId: "cam-a", newId: "new-a", offset: [0, 0, 0] };
const newAngle = { field: ["Param", "Poser", "AngleV"], value: float32Value(60) };

test("a copied ticket takes the cameraSet changes of its object, the others stay the source's", () => {
  const store = storeWith();
  assert.equal(copyCameraTickets(store, "LakeLevelStage", "RaceLevelStage", [{ ...copied, changes: [newAngle] }]), 1);
  assert.equal(angleOf(store, "new-a"), 60);
  const plain = storeWith();
  copyCameraTickets(plain, "LakeLevelStage", "RaceLevelStage", [copied]);
  assert.equal(angleOf(plain, "new-a"), -5);
});

test("a cameraSet naming an object without a ticket is refused", () => {
  assert.throws(
    () => copyCameraTickets(storeWith(), "LakeLevelStage", "RaceLevelStage", [{ ...copied, originalId: "no-ticket", changes: [newAngle] }]),
    /has no camera ticket/,
  );
});

const COPY_FROM_LAKE = { operation: "copyObject", fromMap: "LakeLevelStage", objectId: "o", toMap: "RaceLevelStage", idSeed: "s" };

test("a copy's cameraSet is read (empty key: the copy; else a link path), anything else refused", () => {
  const patch = (cameraSet: JsonValue): string => racePatchText([{ ...COPY_FROM_LAKE, fromList: "ObjectList", cameraSet }]);
  const read = parseBnzon(patch({ "Links.LevelIntroCamera.0": { "Param.Poser.AngleV": { $f32: 60 } } })).operations[0];
  assert.ok(read?.operation === "copyObject");
  assert.deepEqual(read.cameraSet?.get("Links.LevelIntroCamera.0")?.[0]?.field, ["Param", "Poser", "AngleV"]);
  assert.throws(() => parseBnzon(patch({ "Rotate.Y": {} })), /must be a link path/);
  assert.throws(() => parseBnzon(patch(4)), /cameraSet must be an object/);
});

test("cameraFrom: a copied object takes another map's object's ticket (then its cameraSet), under its new id", () => {
  const files = new Map([
    ["Stage/Component/Camera/LakeLevelStage.CameraParam.byml", cameraFile([ticket("cam-a", -5)])],
    ["Stage/Component/Camera/MeltLevelStage.CameraParam.byml", cameraFile([ticket("rail", 33)])],
    ["Stage/Component/Camera/RaceLevelStage.CameraParam.byml", cameraFile([])],
  ]);
  const store = new DataFileStore({ has: (path) => files.has(path), readFile: (path) => present(files.get(path)) });
  const withOther = [{ ...copied, takenFrom: { map: "MeltLevelStage", objectId: "rail" } }];
  copyCameraTickets(store, "LakeLevelStage", "RaceLevelStage", withOther);
  assert.equal(angleOf(store, "new-a"), 33);
  assert.throws(() => copyCameraTickets(storeWith(), "LakeLevelStage", "RaceLevelStage", withOther), /has no camera file/);
});

// A zone that shows a Camera of the mod while a script plays. It is a copy of a zone of the game with a fixed camera.
// The patch says where the camera is and what it looks at.
test("a copied zone's fixed camera is told what to show, whatever its place; the rest of its ticket stays", () => {
  const value = (type: string, entry: BymlValue): BymlHash => hashValue([["CameraParameterValue", hashValue([["Type", type], ["Value", entry]])]]);
  const zone = hashValue([
    ["Id", hashValue([["ObjId", "zone"]])],
    [
      "Param",
      hashValue([
        [
          "Poser",
          hashValue([
            ["AngleH", value("RotateAngleH", float32Value(200))],
            ["AngleV", float32Value(-20)],
            ["Distance", float32Value(12)],
            ["LookAtPos", value("MultVec", hashValue([["X", float32Value(1)], ["Y", float32Value(2)], ["Z", float32Value(3)]]))],
          ]),
        ],
        ["Kept", float32Value(7)],
      ]),
    ],
  ]);
  const files = new Map([
    ["Stage/Component/Camera/LakeLevelStage.CameraParam.byml", cameraFile([zone])],
    ["Stage/Component/Camera/RaceLevelStage.CameraParam.byml", cameraFile([])],
  ]);
  const store = new DataFileStore({ has: (path) => files.has(path), readFile: (path) => present(files.get(path)) });
  const changes = fixedCameraChanges({ lookAt: [10, 20, 30], angleH: 90, angleV: 15, distance: 25 });
  // The copy is 500 m away. The point that it looks at is a place of the map, so it does not move with the copy.
  copyCameraTickets(store, "LakeLevelStage", "RaceLevelStage", [{ originalId: "zone", newId: "mine", offset: [500, 0, 0], changes }]);
  const root = store.getDocument("Stage/Component/Camera/RaceLevelStage.CameraParam.byml", null);
  const read = (...path: string[]): number => float32Of(getAtPath(root, ["Tickets", 0, "Param", ...path])) ?? Number.NaN;
  const looks = (axis: string): number => read("Poser", "LookAtPos", "CameraParameterValue", "Value", axis);
  assert.deepEqual([looks("X"), looks("Y"), looks("Z")], [10, 20, 30]);
  assert.deepEqual(
    [read("Poser", "AngleH", "CameraParameterValue", "Value"), read("Poser", "AngleV"), read("Poser", "Distance"), read("Kept")],
    [90, 15, 25, 7],
  );
});

test("a copy's camera is read, and refused when it cannot be shown", () => {
  const patch = (camera: JsonValue): string => racePatchText([{ ...COPY_FROM_LAKE, fromList: "AreaList", camera }]);
  const read = parseBnzon(patch({ lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 90, angleV: 15, distance: 25 })).operations[0];
  assert.ok(read?.operation === "copyObject");
  assert.deepEqual(read.camera, { lookAt: [1, 2, 3], angleH: 90, angleV: 15, distance: 25 });
  assert.throws(() => parseBnzon(patch({ lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 90, angleV: 90, distance: 25 })), /camera\.angleV must be from -89 to 89/);
  assert.throws(() => parseBnzon(patch(4)), /camera must be an object/);
});
