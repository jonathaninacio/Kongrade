/**
 * The patcher on small invented maps (no game files): each operation does what it says, checks what it must check,
 * and never changes the maps it read.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { decodeTaggedValue, encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { writeSarc } from "../../core/formats/sarc.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { isBymlArray } from "../../core/formats/byml/bymlTypes.ts";
import { countAt, valueAt } from "../support/bymlQuery.ts";
import { hashFrom, inventedMapJson, inventedSource, patchWith, scenariosOf } from "../support/inventedMaps.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";


test("setField changes the field in every scenario, when the old value is the expected one", () => {
  const source = inventedSource({ Race: inventedMapJson() });
  const result = applyBnzonPatch(
    patchWith([
      {
        operation: "setField",
        scenarios: "all",
        map: "Race",
        list: "AreaList",
        objectId: "death",
        field: ["Translate", "Y"],
        expected: decodeTaggedValue({ $f32: -342.8 }, "e"),
        value: decodeTaggedValue({ $f32: -97.8 }, "v"),
      },
    ]),
    source,
  );
  const scenarios = scenariosOf(result.files, "Race");
  assert.ok(isBymlArray(scenarios) && scenarios.items.length === 2);
  for (const scenario of [0, 1]) {
    assert.deepEqual(valueAt(scenarios, `${scenario}.AreaList.0.Translate.Y`), { $f32: Math.fround(-97.8) });
  }
  assert.match(result.report[0] ?? "", /scenarios 1, 2\b/);
});

test("setField stops when the old value is not the expected one", () => {
  const source = inventedSource({ Race: inventedMapJson() });
  assert.throws(
    () =>
      applyBnzonPatch(
        patchWith([
          {
            operation: "setField",
        scenarios: "all",
            map: "Race",
            list: "AreaList",
            objectId: "death",
            field: ["Translate", "Y"],
            expected: decodeTaggedValue({ $f32: 12 }, "e"),
            value: decodeTaggedValue({ $f32: 0 }, "v"),
          },
        ]),
        source,
      ),
    /operation 1 \(setField\).*is \{"\$f32":-342\.79998779296875\}, but the patch expected \{"\$f32":12\}/,
  );
});

test("an operation on an object that does not exist stops the patcher", () => {
  const source = inventedSource({ Race: inventedMapJson() });
  assert.throws(
    () => applyBnzonPatch(patchWith([{ operation: "removeObject", map: "Race", scenarios: "all", list: "AreaList", objectId: "ghost" }]), source),
    /no object with Id "ghost"/,
  );
});

test("addObject adds to every scenario, and refuses an identifier that already exists", () => {
  const source = inventedSource({ Race: inventedMapJson() });
  const added = applyBnzonPatch(
    patchWith([{ operation: "addObject", map: "Race", scenarios: "all", list: "AreaList", object: hashFrom({ Id: "new", Size: { $i32: 3 } }) }]),
    source,
  );
  const scenarios = scenariosOf(added.files, "Race");
  assert.deepEqual([countAt(scenarios, "0.AreaList"), countAt(scenarios, "1.AreaList")], [2, 2]);
  assert.throws(
    () =>
      applyBnzonPatch(
        patchWith([{ operation: "addObject", map: "Race", scenarios: "all", list: "AreaList", object: hashFrom({ Id: "death" }) }]),
        inventedSource({ Race: inventedMapJson() }),
      ),
    /"death" already exists/,
  );
});

test("removeObject removes the object from every scenario that has it", () => {
  const result = applyBnzonPatch(
    patchWith([{ operation: "removeObject", map: "Race", scenarios: "all", list: "ObjectList", objectId: "lamp" }]),
    inventedSource({ Race: inventedMapJson() }),
  );
  const scenarios = scenariosOf(result.files, "Race");
  assert.deepEqual([countAt(scenarios, "0.ObjectList"), countAt(scenarios, "1.ObjectList")], [0, 0]);
});

test("copyObject gives new identifiers to the copy and its links, and changes the listed fields", () => {
  const lake = [
    {
      ObjectList: [
        {
          Id: "cannon",
          Guid: "cannon-guid",
          PreviousIds: ["old"],
          PlacementFileName: "Lake",
          Translate: { Y: { $f32: 1 } },
          Links: { Target: [{ Id: "target", Guid: "target-guid", PlacementFileName: "Lake" }] },
        },
      ],
    },
  ];
  const result = applyBnzonPatch(
    patchWith([
      {
        operation: "copyObject",
        fromScenario: null,
        scenarios: "all",
        fromMap: "Lake",
        fromList: "ObjectList",
        objectId: "cannon",
        toMap: "Race",
        toList: "ObjectList",
        idSeed: "my-cannon",
        remove: [],
        linkIdSeeds: new Map(),
        moveTo: null,
        set: [{ field: ["Translate", "Y"], value: decodeTaggedValue({ $f32: -295 }, "v") }],
      },
    ]),
    inventedSource({ Lake: lake, Race: inventedMapJson() }),
  );
  assert.equal(result.files.has("StageData/Lake.alsarc.zs"), false, "the source map must not be rewritten");
  const scenarios = scenariosOf(result.files, "Race");
  const copy = "0.ObjectList.0";
  assert.notEqual(valueAt(scenarios, `${copy}.Id`), "cannon");
  assert.deepEqual(valueAt(scenarios, `${copy}.PreviousIds`), [valueAt(scenarios, `${copy}.Guid`)]);
  assert.equal(valueAt(scenarios, `${copy}.PlacementFileName`), "Race");
  assert.deepEqual(valueAt(scenarios, `${copy}.Translate`), { Y: { $f32: -295 } });
  assert.notEqual(valueAt(scenarios, `${copy}.Links.Target.0.Id`), "target");
  assert.equal(valueAt(scenarios, `${copy}.Links.Target.0.PlacementFileName`), "Race");
});

test("applying the same patch twice gives the same bytes", () => {
  const patch = patchWith([
    {
      operation: "copyObject",
      fromScenario: null,
      scenarios: "all",
      fromMap: "Race",
      fromList: "ObjectList",
      objectId: "lamp",
      toMap: "Race",
      toList: "ObjectList",
      idSeed: "lamp-copy",
      remove: [],
      linkIdSeeds: new Map(),
      moveTo: null,
      set: [],
    },
  ]);
  const first = applyBnzonPatch(patch, inventedSource({ Race: inventedMapJson() }));
  const second = applyBnzonPatch(patch, inventedSource({ Race: inventedMapJson() }));
  assert.deepEqual(first.files, second.files);
});

test("the patcher never changes the values it read", () => {
  const root = decodeTaggedValue(inventedMapJson(), "map");
  assert.ok(isBymlArray(root));
  const before = JSON.stringify(encodeTaggedValue(root));
  const source: GameFileSource = {
    readFile: () => writeSarc(new Map([["Race.byml", writeByml(root)]])),
    has: (gamePath: string) => gamePath === "StageData/Race.alsarc.zs",
  };
  applyBnzonPatch(
    patchWith([{ operation: "removeObject", map: "Race", scenarios: "all", list: "AreaList", objectId: "death" }]),
    source,
  );
  assert.equal(JSON.stringify(encodeTaggedValue(root)), before);
});
