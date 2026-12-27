/** What the patcher adds to the list of what the game saves: bananas, switches and pegs. */

import assert from "node:assert/strict";
import { type BymlValue, isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { BANANA, DECLARE_FLOOR } from "../support/bananaPatches.ts";
import { countAt, valueAt } from "../support/bymlQuery.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { jsonNumberAt, objectAt, objectsAt } from "../support/jsonQuery.ts";
import { installedOnRace, saveLists } from "../support/madeFiles.ts";

testOnGame("with saveData, the banana gets its cases in the save data list, and the sizes grow by the fitted rules", ({ romfs }) => {
  const withSave: JsonValue = { ...BANANA, saveData: true };
  const result = installedOnRace([DECLARE_FLOOR, withSave], romfs);
  const { before, after } = saveLists(romfs, result);
  assert.equal(countAt(after, "Data.Bool"), countAt(before, "Data.Bool") + 5, "5 new cases");
  assert.equal(countAt(after, "Data.Struct"), countAt(before, "Data.Struct") + 1, "1 new small structure");
  assert.equal(jsonNumberAt(valueAt(after, "MetaData.AllDataSaveOffset")), jsonNumberAt(valueAt(before, "MetaData.AllDataSaveOffset")) + 40);
  assert.equal(jsonNumberAt(valueAt(after, "MetaData.AllDataSaveSize")), jsonNumberAt(valueAt(before, "MetaData.AllDataSaveSize")) + 40);
  assert.equal(jsonNumberAt(valueAt(after, "MetaData.SaveDataOffsetPos.0")), jsonNumberAt(valueAt(before, "MetaData.SaveDataOffsetPos.0")) + 24);
  assert.equal(jsonNumberAt(valueAt(after, "MetaData.SaveDataSize.0")), jsonNumberAt(valueAt(before, "MetaData.SaveDataSize.0")) + 24);
  assert.equal(jsonNumberAt(valueAt(after, "MetaData.SaveDataSize.1")), jsonNumberAt(valueAt(before, "MetaData.SaveDataSize.1")), "other files unchanged");
  assert.ok(result.report.some((line) => line.includes("(5 cases, 3 saved: +24 bytes in the save)")));
});

testOnGame("with saveData, a copied saved switch gets its one case in the save data list", ({ romfs }) => {
  const switchCopy: JsonValue = {
    operation: "copySwitch",
    map: "RaceLevelStage",
    fromMap: "RaceLevelStage",
    fromList: "ObjectList",
    objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
    link: "Links.SaveDestroyedOn.0",
    idSeed: "kept-switch",
    saveData: true,
  };
  const result = installedOnRace([switchCopy], romfs);
  const { before, after } = saveLists(romfs, result);
  assert.equal(countAt(after, "Data.Bool"), countAt(before, "Data.Bool") + 1, "one case");
  assert.equal(countAt(after, "Data.Struct"), countAt(before, "Data.Struct"), "no new structure");
  assert.ok(result.report.some((line) => line.includes("(1 cases, 1 saved: +8 bytes in the save)")));
});

testOnGame("a saved switch can use a banana's 'in the collection' case: no new case, the same Bool", ({ romfs }) => {
  const switchOnBanana: JsonValue = {
    operation: "copySwitch",
    map: "RaceLevelStage",
    fromMap: "RaceLevelStage",
    fromList: "ObjectList",
    objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
    link: "Links.SaveDestroyedOn.0",
    idSeed: "collection-switch",
    savedAs: { bananaCollected: "banana" },
  };
  const withSave: JsonValue = { ...BANANA, saveData: true };
  const result = installedOnRace([switchOnBanana, DECLARE_FLOOR, withSave], romfs);
  const { before, after } = saveLists(romfs, result);
  assert.equal(countAt(after, "Data.Bool"), countAt(before, "Data.Bool") + 5, "only the banana's 5 cases, none for the switch");
  assert.ok(result.report.some((line) => line.includes('uses the "in the collection" case of the banana')));
  assert.throws(
    () => installedOnRace([switchOnBanana, DECLARE_FLOOR, BANANA], romfs),
    /has no save entries: give it "saveData": true first/,
  );
});

testOnGame("with saveKept, a saved switch's case is kept at a change of stratum: reset 1 as a banana's, the game's 33 without it", ({ romfs }) => {
  /**
   * The "ResetTypeValue" of the cases that the patch adds, in the order of the list. These cases hold a yes or a no.
   */
  const addedResets = (saveKept: boolean): number[] => {
    const switchCopy: JsonValue = {
      operation: "copySwitch",
      map: "RaceLevelStage",
      fromMap: "RaceLevelStage",
      fromList: "ObjectList",
      objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
      link: "Links.SaveDestroyedOn.0",
      idSeed: "kept-switch",
      saveData: true,
      ...(saveKept ? { saveKept: true } : {}),
    };
    const result = installedOnRace([switchCopy], romfs);
    const { before, after } = saveLists(romfs, result);
    const cases = objectsAt(valueAt(after, "Data.Bool")).slice(countAt(before, "Data.Bool"));
    return cases.map((entry) => jsonNumberAt(objectAt(entry), "ResetTypeValue"));
  };
  assert.deepEqual(addedResets(true), [1]);
  assert.deepEqual(addedResets(false), [33]);
});

testOnGame("with saveData, a copied peg gets its own case, named by its Id as the game's pegs are", ({ romfs }) => {
  const pegCopy: JsonValue = {
    operation: "copyObject",
    fromMap: "RaceLevelStage",
    fromScenario: 3,
    fromList: "ObjectList",
    objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
    toMap: "RaceLevelStage",
    scenarios: [3],
    idSeed: "kept-peg",
    remove: ["Links.WriteClearMission", "Links.SaveDestroyedOn"],
    saveData: true,
  };
  const result = installedOnRace([pegCopy], romfs);
  const { before, after } = saveLists(romfs, result);
  // The part of the save for the pegs (hash 0x8c596c1d). It has one member for each peg of the game, named by the
  // murmur3 of the Id of the peg.
  const pegs = (root: BymlValue): number => {
    const data = isBymlHash(root) ? root.entries.get("Data") : undefined;
    const list = isBymlHash(data) ? data.entries.get("Struct") : undefined;
    const holder = isBymlArray(list)
      ? list.items.find((entry) => {
          const hash = isBymlHash(entry) ? entry.entries.get("Hash") : undefined;
          return hash !== undefined &&
            typeof hash !== "string" &&
            hash.kind === "scalar" &&
            new DataView(hash.bytes.buffer, hash.bytes.byteOffset, 4).getUint32(0, true) === 0x8c596c1d;
        })
      : undefined;
    const members = isBymlHash(holder) ? holder.entries.get("DefaultValue") : undefined;
    return isBymlArray(members) ? members.items.length : -1;
  };
  assert.equal(pegs(before), 38);
  assert.equal(pegs(after), 39, "one more member in the pegs' structure");
  assert.ok(result.report.some((line) => line.includes("(1 cases, 1 saved: +8 bytes in the save)")));
});
