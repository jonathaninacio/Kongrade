/** The body of a voxel character, added to the shapes that all the maps load. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatches, type ModToApply } from "../../core/bnzon/applyPatches.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import type { BymlHash, BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { readResourceSizeTable, type ResourceSizeTable, roomOf } from "../../core/formats/resourceSizeTable.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { makeVoxelNpcShapeFiles, preloadListsWithoutShape } from "../../core/patcher/voxelNpcShapes.ts";
import { itemsAt, readRoot } from "../support/bymlQuery.ts";
import { testsOnAddOnContent } from "../support/gameFiles.ts";
import { jsonNumberAt, objectAt, objectsAt } from "../support/jsonQuery.ts";
import { madeFile, madePathsIn, madeSizeTable, racePatchText, settingIn } from "../support/madeFiles.ts";
import { present } from "../support/present.ts";

const HOLDER = "Pack/Actor/VoxelNpcShapeHolder.pack.zs";
const ISLAND = "Pack/Actor/VoxelNpcShapeHolderForDKIsland.pack.zs";
const HOLDER_MEMBER = "Component/VoxelParts/VoxelNpcShapeHolder.al__Actor__VoxelPartsParam.bgyml";
const ISLAND_MEMBER = "Component/VoxelParts/VoxelNpcShapeHolderForDKIsland.al__Actor__VoxelPartsParam.bgyml";
const GEOMETRY = "Voxel/Geometry/VoxelBodyDodgeBoy.alsarc";
const BYML = { version: 7 };

const hash = (entries: readonly [string, BymlValue][]): BymlHash => ({ kind: "hash", entries: new Map(entries) });
const shape = (name: string): [string, BymlValue] => [
  name,
  hash([["Geometry", `Work/Voxel/Geometry/${name}.al__gen__VoxelGeometry.gyml`], ["Label", `label of ${name}`]]),
];
const holderPack = (member: string, names: readonly string[]): Uint8Array =>
  writeSarc(
    new Map([
      [member, writeByml(hash([["VoxelPartsMap", hash(names.map(shape))]]), BYML)],
      ["Component/Other.bgyml", writeByml(hash([["Kept", "yes"]]), BYML)],
    ]),
    101,
    8,
  );
const preloadList = (lines: readonly string[]): Uint8Array => writeByml({ kind: "array", items: [...lines] }, BYML);
const shapesOf = (pack: Uint8Array, member: string): JsonObject => {
  return objectAt(settingIn(readSarc(pack).files.get(member)), "VoxelPartsMap");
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

const addDodgeBoy = { operation: "addVoxelNpcShape", shape: "VoxelBodyDodgeBoy" };

test("the operation names a body shape", () => {
  assert.deepEqual(parseBnzon(racePatchText([addDodgeBoy])).operations, [addDodgeBoy]);
  for (const bad of ["", "DodgeBoy", "VoxelBody/../x", 3]) {
    assert.throws(() => parseBnzon(racePatchText([{ ...addDodgeBoy, shape: bad }])), /body shape/);
  }
});

const PRELOAD_FOLDER = "SystemData/PreLoadList";
const SIZE_TABLE = "System/Resource/ResourceSizeTable.Product.rsizetable.zs";
const CAPACITY_TABLE = "RSDB/HeapSize.Product.200.rstbl.byml.zs";

testsOnAddOnContent("two mods that add the shape of DodgeBoy to the real game", ({ romfs }) => {
  const mod = (name: string): ModToApply => ({
    name,
    patch: parseBnzon(racePatchText([addDodgeBoy], { idNamespace: `test/shapes/${name}` })),
    assets: new Map(),
  });
  const made = applyBnzonPatches([mod("first"), mod("second")], romfs);
  const holder = madeFile(made, HOLDER);
  const changedLists = madePathsIn(made, PRELOAD_FOLDER);

  test("the shape is added once", () => {
    const [first, second] = made.mods.map(({ report }) => report.join("\n"));
    assert.match(present(first), /shape VoxelBodyDodgeBoy added/);
    assert.match(present(second), /already there/);
    assert.deepEqual(shapesOf(holder, HOLDER_MEMBER), shapesOf(romfs.readFile(ISLAND), ISLAND_MEMBER));
  });

  test("the other files of the holder of the shapes do not change", () => {
    const withoutShapes = (pack: Uint8Array): ReadonlyMap<string, Uint8Array> =>
      new Map([...readSarc(pack).files].filter(([member]) => member !== HOLDER_MEMBER).sort());
    assert.deepEqual(withoutShapes(holder), withoutShapes(romfs.readFile(HOLDER)));
  });

  test("the holder has as much room as the one of the island, which has as many shapes", () => {
    const roomIn = (table: ResourceSizeTable, path: string): number => present(roomOf(table, path));
    const [before, after] = [readResourceSizeTable(romfs.readFile(SIZE_TABLE)), madeSizeTable(made)];
    assert.ok(roomIn(after, HOLDER_MEMBER) >= roomIn(before, ISLAND_MEMBER));
    const path = HOLDER.replace(/\.zs$/, "");
    assert.ok(roomIn(after, path) - holder.length >= roomIn(before, path) - romfs.readFile(HOLDER).length);
  });

  test("each map that loads the usual shapes also loads the new one, once", () => {
    const linesOf = (data: Uint8Array): readonly BymlValue[] => itemsAt(readRoot(data));
    for (const path of romfs.listPaths().filter((path) => path.startsWith(`${PRELOAD_FOLDER}/`))) {
      const before = linesOf(romfs.readFile(path));
      const after = changedLists.includes(path) ? linesOf(madeFile(made, path)) : before;
      assert.deepEqual(after, changedLists.includes(path) ? [...before, GEOMETRY] : before, path);
      if (after.includes("Pack/Actor/VoxelNpcShapeHolder.pack")) {
        assert.equal(after.filter((line) => line === GEOMETRY).length, 1, path);
      }
    }
  });

  test("each map with a new line can load one more file, and the other maps do not change", () => {
    const changedMaps = new Set(changedLists.map((path) => path.replace(/^.*\/(.+)_\d+\..*$/, "$1")));
    const expected = capacities(romfs.readFile(CAPACITY_TABLE)).map(([map, places]) => [map, places + (changedMaps.has(map) ? 1 : 0)]);
    assert.deepEqual(capacities(madeFile(made, CAPACITY_TABLE)), expected);
  });

  test("nothing else of the game changes", () => {
    const others = [...made.files.keys()].filter((path) => !changedLists.includes(path));
    assert.deepEqual(others.sort(), [HOLDER, CAPACITY_TABLE, SIZE_TABLE].sort());
  });
});

/** How many files each map can hold in memory, by the name of the map. */
function capacities(table: Uint8Array): (readonly [map: string, places: number])[] {
  return objectsAt(encodeTaggedValue(readRoot(table))).map((row) => [
    String(row["__RowId"]).replace(/^.*\/(.+?)\..*$/, "$1"),
    jsonNumberAt(row, "SceneResourceMainCapacityNum"),
  ]);
}
