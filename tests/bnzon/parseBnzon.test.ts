/** Reads a .bnzon file. A correct patch gives its operations. A mistake gives a message that says where it is. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { racePatchText } from "../support/madeFiles.ts";

test("a correct patch is read with typed operations", () => {
  const patch = parseBnzon(
    racePatchText([
      {
        operation: "setField",
        map: "RaceLevelStage",
        list: "AreaList",
        objectId: "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7",
        field: "Translate.Y",
        expected: { $f32: -342.8 },
        value: { $f32: -97.8 },
      },
      { operation: "removeObject", map: "RaceLevelStage", list: "ObjectList", objectId: "x" },
    ]),
  );
  assert.equal(patch.operations.length, 2);
  const first = patch.operations[0];
  assert.ok(first !== undefined && first.operation === "setField");
  assert.deepEqual(first.field, ["Translate", "Y"]);
});

test("a patch says how many layers it makes: 1 when it does not say", () => {
  assert.equal(parseBnzon(racePatchText([])).layerCount, 1);
  assert.equal(parseBnzon(racePatchText([], { layerCount: 3 })).layerCount, 3);
  for (const wrong of [0, 1.5, "2", -1]) {
    assert.throws(() => parseBnzon(racePatchText([], { layerCount: wrong })), /patch\.layerCount/);
  }
});

test("a patch may say it is risky (it changes the game's own content): not risky when it does not say", () => {
  assert.equal(parseBnzon(racePatchText([])).risky, false);
  assert.equal(parseBnzon(racePatchText([], { risky: true })).risky, true);
  assert.throws(() => parseBnzon(racePatchText([], { risky: "yes" })), /patch\.risky/);
});

test("a patch may give its version and description, as texts", () => {
  const plain = parseBnzon(racePatchText([]));
  assert.equal(plain.version, null);
  assert.equal(plain.description, null);
  const described = parseBnzon(racePatchText([], { version: "1.2", description: "A tube to climb." }));
  assert.equal(described.version, "1.2");
  assert.equal(described.description, "A tube to climb.");
  assert.throws(() => parseBnzon(racePatchText([], { version: 2 })), /patch\.version/);
});

test("a patch of version 0.1.0 that names the mod it was made from can still be read", () => {
  const remix = { name: "Plateau", author: "Me", version: "1.0", remix: null };
  assert.deepEqual(parseBnzon(racePatchText([], { remix })), parseBnzon(racePatchText([])));
});

test("field paths turn digits into list positions", () => {
  const patch = parseBnzon(
    racePatchText([
      {
        operation: "setField",
        map: "RaceLevelStage",
        list: "AreaList",
        objectId: "x",
        field: "Links.SwitchAreaOn.0.Id",
        expected: "old",
        value: "new",
      },
    ]),
  );
  const first = patch.operations[0];
  assert.ok(first !== undefined && first.operation === "setField");
  assert.deepEqual(first.field, ["Links", "SwitchAreaOn", 0, "Id"]);
});

test("a patch changes its own map only", () => {
  const remove = (map: string): JsonObject => ({ operation: "removeObject", map, list: "ObjectList", objectId: "x" });
  assert.throws(() => parseBnzon(racePatchText([remove("RaceLevelStage"), remove("LakeLevelStage")])), /operations\[1\].*only changes "RaceLevelStage"/);
  assert.throws(() => parseBnzon(racePatchText([], { map: undefined })), /patch\.map must name the one map/);
  assert.throws(() => parseBnzon(racePatchText([], { scenario: 0 })), /patch\.scenario/);
  const copy = { operation: "copyObject", fromMap: "LakeLevelStage", fromList: "ObjectList", objectId: "x", toMap: "RaceLevelStage", idSeed: "s" };
  assert.doesNotThrow(() => parseBnzon(racePatchText([copy])), "reading another map is allowed");
  assert.throws(() => parseBnzon(racePatchText([{ ...copy, toMap: "LakeLevelStage" }])), /only changes "RaceLevelStage"/);
});

test("mistakes are refused with a message that says where", () => {
  const cases: [string, RegExp][] = [
    ["not json", /not valid JSON/],
    [racePatchText([], { format: "json" }), /not a \.bnzon patch/],
    [racePatchText([], { formatVersion: 2 }), /format version 2/],
    [racePatchText([], { author: "" }), /patch\.author must be a non-empty text/],
    [racePatchText([{ operation: "explode" }]), /operations\[0\]\.operation "explode" is unknown/],
    [racePatchText([{ operation: "removeObject", map: "../../Windows", list: "L", objectId: "x" }]), /stage name/],
    [
      racePatchText([{ operation: "setField", map: "RaceLevelStage", list: "L", objectId: "x", field: "Y", expected: 1, value: 2 }]),
      /operations\[0\]\.expected: 1 has no type/,
    ],
    [racePatchText([{ operation: "setField", map: "RaceLevelStage", list: "L", objectId: "x", field: "a..b", expected: "", value: "" }]), /field path/],
  ];
  for (const [text, message] of cases) {
    assert.throws(() => parseBnzon(text), message, text);
  }
});

test("bakeVoxelShapes reads shapes whose material is a name of the scene's terrain, not a preset slot", () => {
  const cylinder = { shape: "cylinder", centerX: 1, centerZ: 2, baseY: -110, height: 50, radius: 16.6, material: "BaseRock026" };
  const patch = parseBnzon(racePatchText([{ operation: "bakeVoxelShapes", map: "RaceLevelStage", scenarios: [3], shapes: [cylinder] }]));
  const bake = patch.operations[0];
  assert.ok(bake !== undefined && bake.operation === "bakeVoxelShapes");
  assert.deepEqual(bake.scenarios, [3]);
  assert.equal(bake.shapes[0]?.material, "BaseRock026");
  assert.throws(
    () => parseBnzon(racePatchText([{ operation: "bakeVoxelShapes", map: "RaceLevelStage", shapes: [] }])),
    /operations\[0\]\.shapes must be a list/,
  );
  assert.throws(
    () => parseBnzon(racePatchText([{ operation: "bakeVoxelShapes", map: "RaceLevelStage", shapes: [{ ...cylinder, material: "../x" }] }])),
    /material name of the scene's terrain/,
  );
});
