/**
 * Several mods installed at once. They are applied in the order of the list, each one over the ones before it, and they
 * give one set of files. The first tests use small invented maps, and the last ones the game of the user.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyBnzonPatches, type ModToApply } from "../../core/bnzon/applyPatches.ts";
import type { BnzonOperation } from "../../core/bnzon/bnzonTypes.ts";
import { readPatchFile } from "../../core/bnzon/readPatchFile.ts";
import { decodeTaggedValue, encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { roomOf } from "../../core/formats/resourceSizeTable.ts";
import { countAt, itemsAt, readRoot, valueAt } from "../support/bymlQuery.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { hashFrom, inventedMapJson, inventedSource, patchWith, scenariosOf } from "../support/inventedMaps.ts";
import { jsonNumberAt, objectsAt } from "../support/jsonQuery.ts";
import { madeFile, madeRaceMap, madeSizeTable } from "../support/madeFiles.ts";

function mod(name: string, operations: BnzonOperation[], idNamespace = `test/${name}`): ModToApply {
  return { name, patch: { ...patchWith(operations), name, idNamespace }, assets: new Map() };
}

const addArea = (id: string): BnzonOperation => ({ operation: "addObject", map: "Race", scenarios: "all", list: "AreaList", object: hashFrom({ Id: id }) });

const moveDeath = (from: number, to: number): BnzonOperation => ({
  operation: "setField",
  scenarios: "all",
  map: "Race",
  list: "AreaList",
  objectId: "death",
  field: ["Translate", "Y"],
  expected: decodeTaggedValue({ $f32: from }, "e"),
  value: decodeTaggedValue({ $f32: to }, "v"),
});

test("two mods on the same map: one map with the changes of both, and a report for each", () => {
  const result = applyBnzonPatches([mod("A", [addArea("a")]), mod("B", [addArea("b"), moveDeath(-342.8, -97.8)])], inventedSource({ Race: inventedMapJson() }));
  const scenarios = scenariosOf(result.files, "Race");
  assert.equal(countAt(scenarios, "0.AreaList"), 3);
  assert.deepEqual([valueAt(scenarios, "1.AreaList.1.Id"), valueAt(scenarios, "1.AreaList.2.Id")], ["a", "b"]);
  assert.deepEqual(valueAt(scenarios, "0.AreaList.0.Translate.Y"), { $f32: Math.fround(-97.8) });
  assert.deepEqual(result.mods.map((each) => [each.name, each.report.length]), [["A", 1], ["B", 2]]);
  // The order of the mods counts: the area of B comes after the one of A.
  const swapped = scenariosOf(
    applyBnzonPatches([mod("B", [addArea("b")]), mod("A", [addArea("a")])], inventedSource({ Race: inventedMapJson() })).files,
    "Race",
  );
  assert.equal(valueAt(swapped, "0.AreaList.1.Id"), "b");
});

test("a mod that changes what a mod before it changed is refused, named, as a conflict", () => {
  const mods = [mod("A", [moveDeath(-342.8, -97.8)]), mod("B", [moveDeath(-342.8, -50)])];
  assert.throws(
    () => applyBnzonPatches(mods, inventedSource({ Race: inventedMapJson() })),
    /^Error: Mod "B" \(2 of 2\) conflicts with the mods before it \("A"\): /,
  );
  // Two mods add an object with the same identifier.
  assert.throws(
    () => applyBnzonPatches([mod("A", [addArea("x")]), mod("B", [addArea("x")])], inventedSource({ Race: inventedMapJson() })),
    /Mod "B" \(2 of 2\) conflicts .*"x" already exists/,
  );
});

test("a mod that fails on its own is named, without a conflict", () => {
  const mods = [mod("A", [addArea("a")]), mod("B", [moveDeath(-1, -2)])];
  assert.throws(
    () => applyBnzonPatches(mods, inventedSource({ Race: inventedMapJson() })),
    (error: unknown) => error instanceof Error && error.message.startsWith('Mod "B" (2 of 2): ') && !error.message.includes("conflicts"),
  );
  assert.throws(() => applyBnzonPatches([mod("A", [moveDeath(-1, -2)])], inventedSource({ Race: inventedMapJson() })), /^Error: Mod "A" \(1 of 1\): /);
});

test("no mod gives no file", () => {
  assert.equal(applyBnzonPatches([], inventedSource({ Race: inventedMapJson() })).files.size, 0);
});

const CAPACITY_TABLE = "RSDB/HeapSize.Product.200.rstbl.byml.zs";

testsOnGame("two mods with new pieces on the user's game", ({ romfs }) => {
  const { patch } = readPatchFile(fileURLToPath(new URL("../mods/race-test-plateau.bnzon", import.meta.url)));
  /** The mod of the example, as if it was another one: its piece has another name. */
  const plateauMod = (name: string, piece: string): ModToApply => {
    const operations = patch.operations.map((operation) => (operation.operation === "addVoxelPiece" ? { ...operation, name: piece } : operation));
    return { name, patch: { ...patch, name, idNamespace: `test/${name}`, operations }, assets: new Map() };
  };
  const pieces = ["BnzFirstPlateau", "BnzSecondPlateau"] as const;
  const made = applyBnzonPatches([plateauMod("first", pieces[0]), plateauMod("second", pieces[1])], romfs);
  const preloadOf = (data: Uint8Array): readonly string[] => itemsAt(readRoot(data)).map(String);
  const preloadPath = "SystemData/PreLoadList/RaceLevelStage_1.byml.zs";
  const preloaded = preloadOf(madeFile(made, preloadPath));

  test("one list of preloaded files has the lines of the game, unchanged, then the ones of both mods", () => {
    const linesOfGame = preloadOf(romfs.readFile(preloadPath));
    assert.deepEqual(preloaded.slice(0, linesOfGame.length), linesOfGame);
    const added = preloaded.slice(linesOfGame.length);
    // For each piece: its actor and its voxels.
    assert.deepEqual(pieces.map((piece) => added.filter((line) => line.includes(piece)).length), [2, 2]);
  });

  test("one table of sizes has the room of the files of both mods", () => {
    const sizes = madeSizeTable(made);
    const lines = preloaded.filter((line) => pieces.some((piece) => line.includes(piece)));
    assert.deepEqual(lines.filter((line) => roomOf(sizes, line) === undefined), []);
  });

  test("the map can load as many more files as it has new lines, and the other maps do not change", () => {
    const [places, placesOfGame] = [capacities(madeFile(made, CAPACITY_TABLE)), capacities(romfs.readFile(CAPACITY_TABLE))];
    const race = "Work/HeapSize/RaceLevelStage.al__HeapSize.gyml";
    assert.deepEqual(places, new Map([...placesOfGame].map(([map, count]) => [map, map === race ? count + 4 : count])));
  });

  test("both pieces are on the map", () => {
    const map = JSON.stringify(encodeTaggedValue(madeRaceMap(made)));
    assert.ok(pieces.every((piece) => map.includes(piece)));
  });

  test("a second piece of the same name is refused, as a conflict", () => {
    const mods = [plateauMod("first", "BnzSamePlateau"), plateauMod("second", "BnzSamePlateau")];
    assert.throws(() => applyBnzonPatches(mods, romfs), /Mod "second" \(2 of 2\) conflicts/);
  });
});

/** How many files each map can hold in memory, by its line in the table of the game. */
function capacities(table: Uint8Array): ReadonlyMap<string, number> {
  const rows = objectsAt(encodeTaggedValue(readRoot(table)));
  return new Map(rows.map((row) => [String(row["__RowId"]), jsonNumberAt(row, "SceneResourceMainCapacityNum")]));
}
