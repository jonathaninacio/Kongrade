/**
 * How many resources a map can hold. The number goes up when mods add lines to its preload list
 * (core/patcher/resourceCapacity.ts). The game of the test is invented.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { decodeTaggedValue, encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { isBymlArray } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { writeSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { raiseCapacities } from "../../core/patcher/resourceCapacity.ts";
import { readRoot } from "../support/bymlQuery.ts";
import { present } from "../support/present.ts";

const TABLE = "RSDB/HeapSize.Product.200.rstbl.byml.zs";
const OLD_TABLE = "RSDB/HeapSize.Product.100.rstbl.byml.zs";

const row = (map: string, places: number): JsonValue => ({
  SceneHeapSize: { $f32: 20 },
  SceneResourceMainCapacityNum: { $i32: places },
  __RowId: `Work/HeapSize/${map}.al__HeapSize.gyml`,
});

function bymlOf(json: JsonValue): Uint8Array {
  const root = decodeTaggedValue(json, "test");
  assert.ok(isBymlArray(root));
  return writeByml(root, { version: 7 });
}

function gameWith(files: ReadonlyMap<string, Uint8Array>): GameFileSource {
  return {
    has: (path) => files.has(path),
    readFile: (path) => {
      const data = files.get(path);
      assert.ok(data !== undefined, `no ${path}`);
      return data;
    },
  };
}

/** A map that only has its scenarios. */
const mapFile = (map: string, scenarios: number): [string, Uint8Array] => [
  `StageData/${map}.alsarc.zs`,
  writeSarc(new Map([[`${map}.byml`, bymlOf(Array.from({ length: scenarios }, () => ({ ObjectList: [] })))]])),
];

const game = gameWith(
  new Map([
    mapFile("Race", 2),
    mapFile("Small", 1),
    [TABLE, bymlOf([row("Lake", 2300), row("Race", 1800)])],
    [OLD_TABLE, bymlOf([row("Race", 1500)])],
    ["SystemData/PreLoadList/Race_1.byml.zs", bymlOf(["Pack/Actor/Old.pack"])],
    ["SystemData/PreLoadList/Race_2.byml.zs", bymlOf(["Pack/Actor/Old.pack", "Pack/Actor/A.pack"])],
    ["SystemData/PreLoadList/Small_1.byml.zs", bymlOf(["Pack/Actor/Old.pack"])],
    ...["A", "B", "C"].map((name): [string, Uint8Array] => [`Pack/Actor/${name}.pack.zs`, new Uint8Array([1])]),
  ]),
);

const rowsOf = (data: Uint8Array): JsonValue => encodeTaggedValue(readRoot(data));

function mod(name: string, map: string, entries: string[]): { name: string; patch: BnzonPatch; assets: Map<string, Uint8Array> } {
  const patch: BnzonPatch = {
    formatVersion: 1,
    kind: "map",
    tunnels: { arrival: null, exit: null },
    sublayerNames: [],
    releaseNotes: null,
    floorBoxes: null,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "test",
    name,
    author: "test",
    idNamespace: `test/${name}`,
    map,
    scenario: 1, scenarios: [1],
    layerCount: 1,
    risky: false,
    version: null,
    description: null,
    contact: null,
    website: null,
    operations: [{ operation: "addPreloadEntries", map, scenarios: "all", entries }],
  };
  return { name, patch, assets: new Map() };
}

test("a map gets as many places as lines added, in the newest table, the other rows kept", () => {
  const raised = raiseCapacities(game, new Map([["Race", 829]]));
  assert.equal(raised?.gamePath, TABLE);
  assert.deepEqual(rowsOf(present(raised).data), [row("Lake", 2300), row("Race", 2629)]);
  assert.equal(raised?.report.length, 1);
});

test("nothing to write: no line added, a map without a row, a game without the table", () => {
  assert.equal(raiseCapacities(game, new Map([["Race", 0]])), null);
  assert.equal(raiseCapacities(game, new Map([["Small", 12]])), null);
  assert.equal(raiseCapacities(gameWith(new Map()), new Map([["Race", 5]])), null);
});

test("a table that is not as expected is refused", () => {
  const broken = gameWith(new Map([[TABLE, bymlOf([{ __RowId: "Work/HeapSize/Race.al__HeapSize.gyml" }])]]));
  assert.throws(() => raiseCapacities(broken, new Map([["Race", 5]])), /not a whole number/);
});

test("mods together: each adds its own lines, counted once, for the scenario that gets the most", () => {
  // The first mod adds A and B to Race_1. It only adds B to Race_2, which has A already. The second mod adds C to
  // both, and A again.
  const result = applyBnzonPatches(
    [mod("first", "Race", ["Pack/Actor/A.pack", "Pack/Actor/B.pack"]), mod("second", "Race", ["Pack/Actor/C.pack", "Pack/Actor/A.pack"])],
    game,
  );
  const table = result.files.get(TABLE);
  assert.ok(table !== undefined);
  assert.deepEqual(rowsOf(decompressZstd(table)), [row("Lake", 2300), row("Race", 1803)]);
  assert.equal(result.files.has(OLD_TABLE), false);
});

test("a map without a row still installs", () => {
  const result = applyBnzonPatches([mod("small", "Small", ["Pack/Actor/A.pack"])], game);
  assert.deepEqual([...result.files.keys()], ["SystemData/PreLoadList/Small_1.byml.zs"]);
});
