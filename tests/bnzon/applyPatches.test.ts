/**
 * Kongrade Patcher's work on several mods at once (core/bnzon/applyPatches.ts): applied together in the chain's order,
 * each over what the mods before it made, they give one set of files; a mod that fails or conflicts is named. First on
 * small invented maps, then on the user's game: one preload list and one size table for two mods.
 */

import { test } from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { applyBnzonPatches, type ModToApply } from "../../core/bnzon/applyPatches.ts";
import type { BnzonOperation, BnzonPatch } from "../../core/bnzon/bnzonTypes.ts";
import { decodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlHash, isBymlScalar, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { readResourceSizeTable, roomOf } from "../../core/formats/resourceSizeTable.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { RESOURCE_SIZE_TABLE_PATH } from "../../core/patcher/resourceSizes.ts";
import { readPatchFile } from "../../core/bnzon/readPatchFile.ts";
import { countAt, valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";
import { hashFrom, inventedMapJson, inventedSource, patchWith, scenariosOf } from "../support/inventedMaps.ts";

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
  // The order of the chain counts: B's area comes after A's.
  const swapped = scenariosOf(applyBnzonPatches([mod("B", [addArea("b")]), mod("A", [addArea("a")])], inventedSource({ Race: inventedMapJson() })).files, "Race");
  assert.equal(valueAt(swapped, "0.AreaList.1.Id"), "b");
});

test("a mod that changes what a mod before it changed is refused, named, as a conflict", () => {
  const mods = [mod("A", [moveDeath(-342.8, -97.8)]), mod("B", [moveDeath(-342.8, -50)])];
  assert.throws(() => applyBnzonPatches(mods, inventedSource({ Race: inventedMapJson() })), /^Error: Mod "B" \(2 of 2\) conflicts with the mods before it \("A"\): /);
  // Two mods adding the same identifier.
  assert.throws(() => applyBnzonPatches([mod("A", [addArea("x")]), mod("B", [addArea("x")])], inventedSource({ Race: inventedMapJson() })), /Mod "B" \(2 of 2\) conflicts .*"x" already exists/);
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

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("two mods with new pieces on the user's game", { skip: configured.skipReason }, () => {});
} else {
  const plateau = readPatchFile(fileURLToPath(new URL("../../examples/race-test-plateau.bnzon", import.meta.url))).patch;
  /** The example plateau as another mod: its piece renamed, its Ids from another namespace, set elsewhere. */
  const renamed = (name: string, pieceName: string): BnzonPatch => ({
    ...plateau,
    name,
    idNamespace: `test/${name}`,
    operations: plateau.operations.map((operation) => (operation.operation === "addVoxelPiece" ? { ...operation, name: pieceName } : operation)),
  });
  const preloadLines = (files: ReadonlyMap<string, Uint8Array>): string[] => {
    const list = files.get("SystemData/PreLoadList/RaceLevelStage_1.byml.zs");
    assert.ok(list !== undefined, "the preload list of the scenario is written");
    const root = readByml(decompressZstd(list)).root;
    assert.ok(root !== null && root.kind === "array");
    return root.items.filter((item): item is string => typeof item === "string");
  };

  /** How many resources each map can hold, by row. */
  const placesByMap = (data: Uint8Array): Map<string, number> => {
    const root = readByml(data).root;
    assert.ok(root !== null && root.kind === "array");
    return new Map(
      root.items.map((row) => {
        assert.ok(isBymlHash(row));
        const [name, places] = [row.entries.get("__RowId"), row.entries.get("SceneResourceMainCapacityNum")];
        assert.ok(typeof name === "string" && isBymlScalar(places));
        return [name, Buffer.from(places.bytes).readInt32LE(0)];
      }),
    );
  };

  test("two mods with new pieces on the user's game: one preload list and one size table hold both", () => {
    const result = applyBnzonPatches(
      [
        { name: "first", patch: renamed("first", "BnzFirstPlateau"), assets: new Map() },
        { name: "second", patch: renamed("second", "BnzSecondPlateau"), assets: new Map() },
      ],
      configured.romfs,
    );
    const lines = preloadLines(result.files);
    const game = readByml(configured.romfs.readFile("SystemData/PreLoadList/RaceLevelStage_1.byml.zs")).root;
    assert.ok(game !== null && game.kind === "array");
    assert.deepEqual(lines.slice(0, game.items.length), game.items, "the game's lines first, unchanged");
    for (const piece of ["BnzFirstPlateau", "BnzSecondPlateau"]) {
      assert.ok(lines.some((line) => line.includes(piece)), `the preload list has ${piece}`);
    }
    const table = result.files.get(RESOURCE_SIZE_TABLE_PATH);
    assert.ok(table !== undefined);
    const sizes = readResourceSizeTable(decompressZstd(table));
    // Every file a piece preloads (its actor pack, its voxel archive) has room in the one table.
    for (const piece of ["BnzFirstPlateau", "BnzSecondPlateau"]) {
      const pieceLines = lines.filter((line) => line.includes(piece));
      assert.equal(pieceLines.length, 2, `${piece}: its actor pack and its voxel archive`);
      for (const line of pieceLines) {
        assert.ok(roomOf(sizes, line) !== undefined, `the size table has room for ${line}`);
      }
    }
    // The map has as many more places for resources as lines added (two per piece); the other maps are as in the game.
    const capacityPath = "RSDB/HeapSize.Product.200.rstbl.byml.zs";
    const raised = result.files.get(capacityPath);
    assert.ok(raised !== undefined, "the table of the maps' capacities is written");
    const places = placesByMap(decompressZstd(raised));
    const gamePlaces = placesByMap(configured.romfs.readFile(capacityPath));
    const race = "Work/HeapSize/RaceLevelStage.al__HeapSize.gyml";
    assert.equal(places.get(race), (gamePlaces.get(race) ?? 0) + 4);
    assert.deepEqual([...places].filter(([row]) => row !== race), [...gamePlaces].filter(([row]) => row !== race));
    // Both pieces are in the one map.
    const map = scenariosOf(result.files, "RaceLevelStage");
    const names = new Set<string>();
    const gather = (value: BymlValue): void => {
      if (typeof value === "string") {
        names.add(value);
      } else if (value.kind === "array") {
        value.items.forEach(gather);
      } else if (value.kind === "hash") {
        value.entries.forEach(gather);
      }
    };
    gather(map);
    for (const piece of ["BnzFirstPlateau", "BnzSecondPlateau"]) {
      assert.ok([...names].some((name) => name.includes(piece)), `the map holds ${piece}`);
    }
  });

  test("two mods adding a piece of the same name: the second is refused, as a conflict", () => {
    assert.throws(
      () =>
        applyBnzonPatches(
          [
            { name: "first", patch: renamed("first", "BnzSamePlateau"), assets: new Map() },
            { name: "second", patch: renamed("second", "BnzSamePlateau"), assets: new Map() },
          ],
          configured.romfs,
        ),
      /Mod "second" \(2 of 2\) conflicts/,
    );
  });
}
