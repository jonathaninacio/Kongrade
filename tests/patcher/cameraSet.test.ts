// "cameraSet": a copy's camera tickets (the floor intro's framing) changed as the patch says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyCameraTickets, fixedCameraChanges } from "../../core/patcher/cameraTickets.ts";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { DataFileStore } from "../../core/patcher/dataFiles.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { BymlTypeCode, type BymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";

const f32 = (value: number): BymlValue => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
};
const hash = (entries: [string, BymlValue][]): BymlHash => ({ kind: "hash", entries: new Map(entries) });
const ticket = (id: string, angleV: number): BymlHash =>
  hash([
    ["Id", hash([["ObjId", id]])],
    ["Param", hash([["Poser", hash([["AngleV", f32(angleV)], ["StartDistance", f32(60)]])]])],
  ]);
const cameraFile = (tickets: BymlHash[]): Uint8Array => writeByml(hash([["Tickets", { kind: "array", items: tickets }]]), { version: 7 });

function storeWith(): DataFileStore {
  const files = new Map([
    ["Stage/Component/Camera/LakeLevelStage.CameraParam.byml", cameraFile([ticket("cam-a", -5)])],
    ["Stage/Component/Camera/RaceLevelStage.CameraParam.byml", cameraFile([])],
  ]);
  return new DataFileStore({ has: (path) => files.has(path), readFile: (path) => files.get(path)! });
}

const angleOf = (store: DataFileStore, id: string): number => {
  const root = store.getDocument("Stage/Component/Camera/RaceLevelStage.CameraParam.byml", null) as BymlHash;
  const tickets = (root.entries.get("Tickets") as unknown as { items: BymlHash[] }).items;
  const found = tickets.find((item) => (item.entries.get("Id") as BymlHash).entries.get("ObjId") === id)!;
  const angle = ((found.entries.get("Param") as BymlHash).entries.get("Poser") as BymlHash).entries.get("AngleV") as { bytes: Uint8Array };
  return new DataView(angle.bytes.buffer, angle.bytes.byteOffset, 4).getFloat32(0, true);
};

test("a copied ticket takes the cameraSet changes of its object, the others stay the source's", () => {
  const store = storeWith();
  const changes = new Map([["cam-a", [{ field: ["Param", "Poser", "AngleV"], value: f32(60) }]]]);
  assert.equal(copyCameraTickets(store, "LakeLevelStage", "RaceLevelStage", [{ originalId: "cam-a", newId: "new-a", offset: [0, 0, 0] }], changes), 1);
  assert.equal(angleOf(store, "new-a"), 60);
  const plain = storeWith();
  copyCameraTickets(plain, "LakeLevelStage", "RaceLevelStage", [{ originalId: "cam-a", newId: "new-a", offset: [0, 0, 0] }]);
  assert.equal(angleOf(plain, "new-a"), -5);
});

test("a cameraSet naming an object without a ticket is refused", () => {
  const changes = new Map([["no-ticket", [{ field: ["Param", "Poser", "AngleV"], value: f32(60) }]]]);
  assert.throws(
    () => copyCameraTickets(storeWith(), "LakeLevelStage", "RaceLevelStage", [{ originalId: "cam-a", newId: "new-a", offset: [0, 0, 0] }], changes),
    /has no camera ticket/,
  );
});

test("a copy's cameraSet is read (empty key: the copy; else a link path), anything else refused", () => {
  const patch = (cameraSet: unknown): string =>
    JSON.stringify({
      format: "bnzon", formatVersion: 1, recompVersion: "0.5.1", game: "dkb", gameVersion: "3.2.0", tool: "t", name: "n", author: "a",
      idNamespace: "x/y", map: "RaceLevelStage", scenario: 3,
      operations: [{ operation: "copyObject", fromMap: "LakeLevelStage", fromList: "ObjectList", objectId: "o", toMap: "RaceLevelStage", idSeed: "s", cameraSet }],
    });
  const read = parseBnzon(patch({ "Links.LevelIntroCamera.0": { "Param.Poser.AngleV": { $f32: 60 } } })).operations[0];
  assert.ok(read?.operation === "copyObject");
  assert.deepEqual(read.cameraSet?.get("Links.LevelIntroCamera.0")?.[0]?.field, ["Param", "Poser", "AngleV"]);
  assert.throws(() => parseBnzon(patch({ "Rotate.Y": {} })), /must be empty \(the copy\) or a link path/);
  assert.throws(() => parseBnzon(patch(4)), /cameraSet must be an object/);
});

test("cameraFrom: a copied object takes another map's object's ticket (then its cameraSet), under its new id", () => {
  const files = new Map([
    ["Stage/Component/Camera/LakeLevelStage.CameraParam.byml", cameraFile([ticket("cam-a", -5)])],
    ["Stage/Component/Camera/MeltLevelStage.CameraParam.byml", cameraFile([ticket("rail", 33)])],
    ["Stage/Component/Camera/RaceLevelStage.CameraParam.byml", cameraFile([])],
  ]);
  const store = new DataFileStore({ has: (path) => files.has(path), readFile: (path) => files.get(path)! });
  const copied = [{ originalId: "cam-a", newId: "new-a", offset: [0, 0, 0] as [number, number, number] }];
  copyCameraTickets(store, "LakeLevelStage", "RaceLevelStage", copied, new Map(), new Map([["cam-a", { map: "MeltLevelStage", objectId: "rail" }]]));
  assert.equal(angleOf(store, "new-a"), 33);
  assert.throws(
    () => copyCameraTickets(storeWith(), "LakeLevelStage", "RaceLevelStage", copied, new Map(), new Map([["cam-a", { map: "MeltLevelStage", objectId: "rail" }]])),
    /has no camera file/,
  );
});

// A camera zone that shows a Camera of the mod while a script plays: a copy of one of the game's
// fixed camera zones, told where to stand and what to look at.
test("a copied zone's fixed camera is told what to show, whatever its place; the rest of its ticket stays", () => {
  const value = (type: string, entry: BymlValue): BymlHash => hash([["CameraParameterValue", hash([["Type", type], ["Value", entry]])]]);
  const zone = hash([
    ["Id", hash([["ObjId", "zone"]])],
    ["Param", hash([["Poser", hash([["AngleH", value("RotateAngleH", f32(200))], ["AngleV", f32(-20)], ["Distance", f32(12)], ["LookAtPos", value("MultVec", hash([["X", f32(1)], ["Y", f32(2)], ["Z", f32(3)]]))]])], ["Kept", f32(7)]])],
  ]);
  const files = new Map([
    ["Stage/Component/Camera/LakeLevelStage.CameraParam.byml", cameraFile([zone])],
    ["Stage/Component/Camera/RaceLevelStage.CameraParam.byml", cameraFile([])],
  ]);
  const store = new DataFileStore({ has: (path) => files.has(path), readFile: (path) => files.get(path)! });
  const changes = new Map([["zone", fixedCameraChanges({ lookAt: [10, 20, 30], angleH: 90, angleV: 15, distance: 25 })]]);
  // The copy stands 500 m away: what it looks at is said in the map's places, not moved with it.
  copyCameraTickets(store, "LakeLevelStage", "RaceLevelStage", [{ originalId: "zone", newId: "mine", offset: [500, 0, 0] }], changes);
  const root = store.getDocument("Stage/Component/Camera/RaceLevelStage.CameraParam.byml", null);
  const read = (...path: string[]): number => {
    const { bytes } = getAtPath(root, ["Tickets", 0, "Param", ...path]) as { bytes: Uint8Array };
    return new DataView(bytes.buffer, bytes.byteOffset, 4).getFloat32(0, true);
  };
  const looks = (axis: string): number => read("Poser", "LookAtPos", "CameraParameterValue", "Value", axis);
  assert.deepEqual([looks("X"), looks("Y"), looks("Z")], [10, 20, 30]);
  assert.deepEqual([read("Poser", "AngleH", "CameraParameterValue", "Value"), read("Poser", "AngleV"), read("Poser", "Distance"), read("Kept")], [90, 15, 25, 7]);
});

test("a copy's camera is read, and refused when it cannot be shown", () => {
  const patch = (camera: unknown): string =>
    JSON.stringify({
      format: "bnzon", formatVersion: 1, recompVersion: "0.5.1", game: "dkb", gameVersion: "3.2.0", tool: "t", name: "n", author: "a",
      idNamespace: "x/y", map: "RaceLevelStage", scenario: 3,
      operations: [{ operation: "copyObject", fromMap: "LakeLevelStage", fromList: "AreaList", objectId: "o", toMap: "RaceLevelStage", idSeed: "s", camera }],
    });
  const read = parseBnzon(patch({ lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 90, angleV: 15, distance: 25 })).operations[0];
  assert.ok(read?.operation === "copyObject");
  assert.deepEqual(read.camera, { lookAt: [1, 2, 3], angleH: 90, angleV: 15, distance: 25 });
  assert.throws(() => parseBnzon(patch({ lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 90, angleV: 90, distance: 25 })), /camera\.angleV must be from -89 to 89/);
  assert.throws(() => parseBnzon(patch(4)), /camera must be an object/);
});
