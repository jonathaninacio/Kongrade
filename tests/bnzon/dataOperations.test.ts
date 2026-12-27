/** The operations of a patch that change the data files of the game, and the lists of files to load. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { decodeTaggedValue, encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { isJsonObject, type JsonValue } from "../../core/formats/json.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { lakeAndRace, madeDocument, patchOfRace, PRESET_ARCHIVE, PRESET_MEMBER } from "../support/lakeAndRace.ts";
import { racePatchText } from "../support/madeFiles.ts";

test("data values: a new key is added, an existing one is changed only when it has the expected value", () => {
  const value = decodeTaggedValue("seal-list", "test");
  const result = applyBnzonPatch(
    patchOfRace([
      { operation: "setDataValue", file: PRESET_ARCHIVE, member: PRESET_MEMBER, field: ["Seal"], expected: null, value },
      {
        operation: "setDataValue",
        file: PRESET_ARCHIVE,
        member: PRESET_MEMBER,
        field: ["Rock"],
        expected: decodeTaggedValue("rock-list", "test"),
        value: decodeTaggedValue("new-rock", "test"),
      },
    ]),
    lakeAndRace(),
  );
  const preset = madeDocument(result.files, PRESET_ARCHIVE, PRESET_MEMBER);
  assert.equal(valueAt(preset, "Seal"), "seal-list");
  assert.equal(valueAt(preset, "Rock"), "new-rock");
  assert.deepEqual(encodeTaggedValue(madeDocument(result.files, PRESET_ARCHIVE, "Other.bgyml")), { A: "b" }, "other members are kept");

  const addAgain = () =>
    applyBnzonPatch(
      patchOfRace([{ operation: "setDataValue", file: PRESET_ARCHIVE, member: PRESET_MEMBER, field: ["Rock"], expected: null, value }]),
      lakeAndRace(),
    );
  assert.throws(addAgain, /already exists/);
  const wrongExpected = () =>
    applyBnzonPatch(
      patchOfRace([{ operation: "setDataValue", file: PRESET_ARCHIVE, member: PRESET_MEMBER, field: ["Rock"], expected: value, value }]),
      lakeAndRace(),
    );
  assert.throws(wrongExpected, /the patch expected/);
});

test("an appended entry is a copy of the one matching entry, with its changes", () => {
  const append = (where: JsonValue): BnzonPatch =>
    patchOfRace([
      {
        operation: "appendDataEntry",
        file: PRESET_ARCHIVE,
        member: PRESET_MEMBER,
        list: ["Floors"],
        copyWhere: new Map(Object.entries(isJsonObject(where) ? where : {}).map(([key, item]) => [key, decodeTaggedValue(item ?? null, key)])),
        set: [{ field: ["FloorNum"], value: decodeTaggedValue({ $i32: 1101 }, "test") }],
      },
    ]);
  const result = applyBnzonPatch(append({ InfoType: "Floor" }), lakeAndRace());
  const preset = madeDocument(result.files, PRESET_ARCHIVE, PRESET_MEMBER);
  assert.deepEqual(valueAt(preset, "Floors.2"), { InfoType: "Floor", FloorNum: { $i32: 1101 } });
  assert.deepEqual(valueAt(preset, "Floors.0.FloorNum"), { $i32: 1100 }, "the model entry is kept");
  assert.throws(() => applyBnzonPatch(append({ InfoType: "None" }), lakeAndRace()), /0 entries matching/);
});

test("preload entries go to every scenario's list, and an unknown file is refused", () => {
  const add = (entries: string[]): BnzonPatch => patchOfRace([{ operation: "addPreloadEntries", map: "Race", scenarios: "all", entries }]);
  const result = applyBnzonPatch(add(["Pack/Actor/Cannon.pack"]), lakeAndRace());
  for (const scenario of [1, 2]) {
    assert.deepEqual(encodeTaggedValue(madeDocument(result.files, `SystemData/PreLoadList/Race_${scenario}.byml.zs`)), [
      "Pack/Actor/Old.pack",
      "Pack/Actor/Cannon.pack",
    ]);
  }
  assert.throws(() => applyBnzonPatch(add(["Pack/Actor/Missing.pack"]), lakeAndRace()), /not a file of the game/);
});

test("the patch reader refuses data operations on files the patcher writes itself, and unsafe paths", () => {
  const setValue = (file: string): string =>
    racePatchText([{ operation: "setDataValue", file, field: "A", isNew: true, value: "x" }]);
  assert.throws(() => parseBnzon(setValue("StageData/RaceLevelStage.alsarc.zs")), /written by the patcher itself/);
  assert.throws(() => parseBnzon(setValue("../outside.byml")), /not a safe path/);
  assert.throws(() => parseBnzon(setValue("Voxel/./x.byml")), /not a safe path/);
  assert.doesNotThrow(() => parseBnzon(setValue("Voxel/VoxelMaterialPreset.alsarc.zs")));
  assert.throws(
    () => parseBnzon(racePatchText([{ operation: "setDataValue", file: "a.byml", field: "A", value: "x" }])),
    /either "expected"/,
  );
});
