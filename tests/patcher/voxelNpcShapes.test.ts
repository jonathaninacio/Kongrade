/**
 * A voxel NPC's body shape added to the game's usual holder of shapes (core/patcher/voxelNpcShapes.ts and the
 * operation "addVoxelNpcShape"): on an invented game, and, with the user's game, DodgeBoy's shape added by two mods.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { BymlHash, BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { readResourceSizeTable, roomOf } from "../../core/formats/resourceSizeTable.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { makeVoxelNpcShapeFiles, preloadListsWithoutShape } from "../../core/patcher/voxelNpcShapes.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const HOLDER = "Pack/Actor/VoxelNpcShapeHolder.pack.zs";
const ISLAND = "Pack/Actor/VoxelNpcShapeHolderForDKIsland.pack.zs";
const HOLDER_MEMBER = "Component/VoxelParts/VoxelNpcShapeHolder.al__Actor__VoxelPartsParam.bgyml";
const ISLAND_MEMBER = "Component/VoxelParts/VoxelNpcShapeHolderForDKIsland.al__Actor__VoxelPartsParam.bgyml";
const GEOMETRY = "Voxel/Geometry/VoxelBodyDodgeBoy.alsarc";
const BYML = { version: 7 };

const hash = (entries: readonly [string, BymlValue][]): BymlHash => ({ kind: "hash", entries: new Map(entries) });
const shape = (name: string): [string, BymlValue] => [name, hash([["Geometry", `Work/Voxel/Geometry/${name}.al__gen__VoxelGeometry.gyml`], ["Label", `label of ${name}`]])];
const holderPack = (member: string, names: readonly string[]): Uint8Array =>
  writeSarc(new Map([[member, writeByml(hash([["VoxelPartsMap", hash(names.map(shape))]]), BYML)], ["Component/Other.bgyml", writeByml(hash([["Kept", "yes"]]), BYML)]]), 101, 8);
const preloadList = (lines: readonly string[]): Uint8Array => writeByml({ kind: "array", items: [...lines] }, BYML);
const shapesOf = (pack: Uint8Array, member: string): Record<string, unknown> => {
  const data = readSarc(pack).files.get(member);
  assert.ok(data !== undefined);
  return (encodeTaggedValue(readByml(data).root!) as { VoxelPartsMap: Record<string, unknown> }).VoxelPartsMap;
};

function inventedGame(islandShapes = ["VoxelBodyA", "VoxelBodyDodgeBoy", "VoxelBodyZebra"]): GameFileSource {
  const files = new Map<string, Uint8Array>([
    [HOLDER, holderPack(HOLDER_MEMBER, ["VoxelBodyA", "VoxelBodyZebra"])],
    [ISLAND, holderPack(ISLAND_MEMBER, islandShapes)],
    [`${GEOMETRY}.zs`, new Uint8Array([1])],
    ["SystemData/PreLoadList/WithBoth_1.byml.zs", preloadList(["Pack/Actor/VoxelNpcShapeHolder.pack", GEOMETRY])],
    ["SystemData/PreLoadList/Without_4.byml.zs", preloadList(["Pack/Actor/VoxelNpcShapeHolder.pack"])],
    ["SystemData/PreLoadList/Island_1.byml.zs", preloadList(["Pack/Actor/VoxelNpcShapeHolderForDKIsland.pack"])],
    ["SystemData/PreLoadList/NoVoxelNpc_1.byml.zs", preloadList(["Pack/Actor/Other.pack"])],
  ]);
  return {
    has: (path) => files.has(path),
    readFile: (path) => {
      const data = files.get(path);
      assert.ok(data !== undefined, `no ${path}`);
      return data;
    },
    listPaths: () => [...files.keys()],
  };
}

test("the island's shape is added to the usual holder, the others kept as they are", () => {
  const game = inventedGame();
  const made = makeVoxelNpcShapeFiles(game, "VoxelBodyDodgeBoy");
  assert.ok(made.pack !== null);
  const { VoxelBodyDodgeBoy, ...others } = shapesOf(made.pack, HOLDER_MEMBER);
  assert.deepEqual(VoxelBodyDodgeBoy, shapesOf(game.readFile(ISLAND), ISLAND_MEMBER)["VoxelBodyDodgeBoy"]);
  assert.deepEqual(others, shapesOf(game.readFile(HOLDER), HOLDER_MEMBER));
  assert.deepEqual(readSarc(made.pack).files.get("Component/Other.bgyml"), readSarc(game.readFile(HOLDER)).files.get("Component/Other.bgyml"));
  assert.equal(made.preloadLine, GEOMETRY);
});

test("a holder that already has the shape is left alone", () => {
  const game = inventedGame();
  const first = makeVoxelNpcShapeFiles(game, "VoxelBodyDodgeBoy").pack;
  assert.ok(first !== null);
  const after: GameFileSource = { has: (path) => game.has(path), readFile: (path) => (path === HOLDER ? first : game.readFile(path)) };
  assert.equal(makeVoxelNpcShapeFiles(after, "VoxelBodyDodgeBoy").pack, null);
});

test("a shape the island does not have is refused, and a game without the island too", () => {
  assert.throws(() => makeVoxelNpcShapeFiles(inventedGame(["VoxelBodyA"]), "VoxelBodyDodgeBoy"), /no shape "VoxelBodyDodgeBoy"/);
  const game = inventedGame();
  const noIsland: GameFileSource = { has: (path) => path !== ISLAND && game.has(path), readFile: (path) => game.readFile(path) };
  assert.throws(() => makeVoxelNpcShapeFiles(noIsland, "VoxelBodyDodgeBoy"), /add-on content/);
});

test("only the preload lists with the usual holder and without the geometry get it", () => {
  assert.deepEqual(preloadListsWithoutShape(inventedGame(), GEOMETRY), ["Without_4"]);
  const game = inventedGame();
  assert.throws(() => preloadListsWithoutShape({ has: (path) => game.has(path), readFile: (path) => game.readFile(path) }, GEOMETRY), /cannot be listed/);
});

const patchText = (operations: readonly unknown[], idNamespace = "test/shapes"): string =>
  JSON.stringify({
    format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0",
    tool: "test", name: "test", author: "test", idNamespace, map: "RaceLevelStage", scenario: 1, operations,
  });
const addDodgeBoy = { operation: "addVoxelNpcShape", shape: "VoxelBodyDodgeBoy" };

test("the operation names a body shape", () => {
  assert.deepEqual(parseBnzon(patchText([addDodgeBoy])).operations, [addDodgeBoy]);
  for (const bad of ["", "DodgeBoy", "VoxelBody/../x", 3]) {
    assert.throws(() => parseBnzon(patchText([{ ...addDodgeBoy, shape: bad }])), /body shape/);
  }
});

const configured = openConfiguredRomfs();
const skip = "skipReason" in configured ? configured.skipReason : configured.hasAddOnContent ? false : "The game has no add-on content (DK Island).";

test("the real game: two mods add DodgeBoy's shape once, with its room and its geometry preloaded everywhere", { skip }, () => {
  assert.ok("romfs" in configured);
  const { romfs } = configured;
  const mod = (name: string) => ({ name, patch: parseBnzon(patchText([addDodgeBoy], `test/shapes/${name}`)), assets: new Map<string, Uint8Array>() });
  const { files, mods } = applyBnzonPatches([mod("first"), mod("second")], romfs);
  assert.match(mods[0]!.report.join("\n"), /shape VoxelBodyDodgeBoy added/);
  assert.match(mods[1]!.report.join("\n"), /already there/);

  const stored = files.get(HOLDER);
  assert.ok(stored !== undefined);
  const pack = decompressZstd(stored);
  assert.deepEqual(shapesOf(pack, HOLDER_MEMBER), shapesOf(romfs.readFile(ISLAND), ISLAND_MEMBER));
  const original = readSarc(romfs.readFile(HOLDER)).files;
  const rewritten = readSarc(pack).files;
  assert.deepEqual([...rewritten.keys()].sort(), [...original.keys()].sort());
  for (const [member, data] of original) {
    if (member !== HOLDER_MEMBER) {
      assert.deepEqual(rewritten.get(member), data, member);
    }
  }

  // Room: as the island's holder at least, which has as many shapes.
  const tablePath = "System/Resource/ResourceSizeTable.Product.rsizetable.zs";
  const before = readResourceSizeTable(romfs.readFile(tablePath));
  const after = readResourceSizeTable(decompressZstd(files.get(tablePath)!));
  assert.ok(roomOf(after, HOLDER_MEMBER)! >= roomOf(before, ISLAND_MEMBER)!);
  assert.ok(roomOf(after, HOLDER.replace(/\.zs$/, ""))! - pack.length >= roomOf(before, HOLDER.replace(/\.zs$/, ""))! - romfs.readFile(HOLDER).length);

  // Every list that loads the usual holder loads the geometry; only the lists that lacked it are changed, by one line.
  const listOf = (data: Uint8Array): string[] => encodeTaggedValue(readByml(data).root!) as string[];
  const changed = [...files.keys()].filter((path) => path.startsWith("SystemData/PreLoadList/"));
  for (const path of romfs.listPaths().filter((path) => path.startsWith("SystemData/PreLoadList/"))) {
    const own = listOf(romfs.readFile(path));
    const now = changed.includes(path) ? listOf(decompressZstd(files.get(path)!)) : own;
    if (now.includes("Pack/Actor/VoxelNpcShapeHolder.pack")) {
      assert.equal(now.filter((line) => line === GEOMETRY).length, 1, path);
    }
    if (changed.includes(path)) {
      assert.deepEqual(now, [...own, GEOMETRY], path);
    }
  }
  // Each map whose list got the line can hold one more resource; the other maps are as in the game.
  const capacityPath = "RSDB/HeapSize.Product.200.rstbl.byml.zs";
  const capacities = (data: Uint8Array): [string, number][] =>
    (encodeTaggedValue(readByml(data).root!) as { __RowId: string; SceneResourceMainCapacityNum: { $i32: number } }[]).map((row) => [
      row.__RowId.replace(/^.*\/(.+?)\..*$/, "$1"),
      row.SceneResourceMainCapacityNum.$i32,
    ]);
  const changedMaps = new Set(changed.map((path) => path.replace(/^.*\/(.+)_\d+\..*$/, "$1")));
  assert.deepEqual(
    capacities(decompressZstd(files.get(capacityPath)!)),
    capacities(romfs.readFile(capacityPath)).map(([map, places]) => [map, places + (changedMaps.has(map) ? 1 : 0)]),
  );
  assert.deepEqual([...files.keys()].filter((path) => !changed.includes(path)).sort(), [HOLDER, capacityPath, tablePath].sort());
});
