/**
 * Adding a voxel piece to the user's real RaceLevelStage map, and the resource size table it needs.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray } from "../../core/formats/byml/bymlTypes.ts";
import { readResourceSizeTable, roomOf, writeResourceSizeTable } from "../../core/formats/resourceSizeTable.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { buildPieceGameFiles } from "../../core/voxel/voxelPieceFiles.ts";
import { openStageMap } from "../../core/maps/stageMapFile.ts";
import { RESOURCE_SIZE_TABLE_PATH } from "../../core/patcher/resourceSizes.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";
import { valueAt } from "../support/bymlQuery.ts";

const examplePath = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "examples", "race-test-plateau.bnzon");
const configured = openConfiguredRomfs();

if ("skipReason" in configured) {
  test("a voxel piece on the real RaceLevelStage map", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("the game's resource size table is rewritten with the same bytes", () => {
    const bytes = romfs.readFile(RESOURCE_SIZE_TABLE_PATH);
    assert.deepEqual(writeResourceSizeTable(readResourceSizeTable(bytes)), bytes);
  });

  test("a game rock whose visibility box is the shared one keeps it (the first real map, 2026-12-19: the install stopped)", () => {
    const base = "LevelCommonParts09";
    const archives = {
      geometryArchive: romfs.readFile(`Voxel/Geometry/${base}.alsarc.zs`),
      voxelDataArchive: romfs.readFile(`ObjectData/Voxel/${base}.alsarc.zs`),
      aabbMin: [0, 0, 0] as const,
      aabbMax: [10, 10, 10] as const,
    };
    const made = buildPieceGameFiles(romfs, "BnzTestRock", archives, "Default", base, base);
    const pack = readSarc(made.files.get("Pack/Actor/PieceMod_BnzTestRock.pack.zs") ?? new Uint8Array()).files;
    assert.ok(pack.has("Component/Clipping/VoxelActor.al__Actor__ClippingParam.bgyml"));
    const actor = readByml(pack.get("Actor/PieceMod_BnzTestRock.al__Actor__ActorParam.bgyml") ?? new Uint8Array()).root;
    assert.ok(actor !== null);
    assert.equal(valueAt(actor, "$parent"), `Work/Actor/${base}.al__Actor__ActorParam.gyml`);
    assert.throws(() => valueAt(actor, "Components.Clipping"), /no value/);
  });

  test("a Write block that the Erase blocks take away whole is left out, and said (an empty piece that breaks crashed the game, 2026-12-19)", () => {
    const patch = JSON.parse(readFileSync(examplePath, "utf-8")) as { operations: Record<string, unknown>[] };
    const plateau = patch.operations.find((operation) => operation["operation"] === "addVoxelPiece") ?? {};
    const { shapes: _shapes, rotationY: _turn, ...rest } = plateau;
    const point = (value: number): object => ({ X: value, Y: value, Z: value });
    const solid = (effect: string, size: number): object => ({ form: "sphere", effect, center: point(5), size: point(size), rotation: point(0), material: "Rock_Type_00" });
    const block = (name: string, hole: number): object => ({
      ...rest,
      name,
      partsType: "MapObjDefault",
      idSeed: name,
      solids: { solids: [solid("write", 6), solid("erase", hole)], rotation: point(0), scale: point(1), cellSize: 1, rainfalls: [] },
    });
    patch.operations = [block("BnzErased", 12), block("BnzHollow", 3)] as Record<string, unknown>[];
    const result = applyBnzonPatch(parseBnzon(JSON.stringify(patch)), romfs);
    assert.equal(result.warnings.filter((line) => /BnzErased.*left out: the blocks that erase take all of it away\.$/.test(line)).length, 1);
    assert.ok(!result.warnings.some((line) => line.includes("BnzHollow")));
    assert.ok(![...result.files.keys()].some((path) => path.includes("BnzErased")));
    assert.ok(result.files.has("ObjectData/Voxel/BnzHollow.alsarc.zs"));
  });

  test("a Write block too small for its cells is left out with its own reason, also under an Erase block", () => {
    const patch = JSON.parse(readFileSync(examplePath, "utf-8")) as { operations: Record<string, unknown>[] };
    const plateau = patch.operations.find((operation) => operation["operation"] === "addVoxelPiece") ?? {};
    const { shapes: _shapes, rotationY: _turn, ...rest } = plateau;
    const point = (value: number): object => ({ X: value, Y: value, Z: value });
    const sphere = (effect: string, size: number, center: number): object => ({ form: "sphere", effect, center: point(center), size: point(size), rotation: point(0), material: "Rock_Type_00" });
    const block = (name: string, solids: object[], cellSize: number, partsType: string): object => ({
      ...rest,
      name,
      partsType,
      idSeed: name,
      solids: { solids, rotation: point(0), scale: point(1), cellSize, rainfalls: [] },
    });
    // A snowman's eye as Export places it (its piece's origin 1 cm under its box): no cell of 0.5 m has its centre inside.
    patch.operations = [
      block("BnzEye", [sphere("write", 0.55, 0.285)], 0.5, "MapObj50cm"),
      block("BnzButton", [sphere("write", 0.55, 0.285), sphere("erase", 3, 0.285)], 0.5, "MapObj50cm"),
      block("BnzPebble", [sphere("write", 1, 0.51)], 1, "MapObjDefault"),
      block("BnzBall", [sphere("write", 0.9, 0.46)], 0.5, "MapObj50cm"),
    ] as Record<string, unknown>[];
    const result = applyBnzonPatch(parseBnzon(JSON.stringify(patch)), romfs);
    const said = (name: string): string[] => result.warnings.filter((line) => line.includes(`voxel piece ${name} `));
    const smallest = "left out: it is too small for its cells of 0.5 m, so it holds none of them. Make it bigger (a ball 0.9 m across always holds a cell); cells of 0.5 m are the smallest.";
    assert.equal(said("BnzEye").length, 1);
    assert.ok(said("BnzEye")[0]?.endsWith(smallest), said("BnzEye")[0]);
    assert.ok(said("BnzButton")[0]?.endsWith(smallest), said("BnzButton")[0]);
    assert.ok(said("BnzPebble")[0]?.endsWith("too small for its cells of 1 m, so it holds none of them. Make it bigger (a ball 1.8 m across always holds a cell), or give it smaller cells."), said("BnzPebble")[0]);
    assert.ok(!result.warnings.some((line) => line.includes("erase")));
    assert.deepEqual(said("BnzBall"), []);
    for (const name of ["BnzEye", "BnzButton", "BnzPebble"]) {
      assert.ok(![...result.files.keys()].some((path) => path.includes(name)), name);
    }
    assert.ok(result.files.has("ObjectData/Voxel/BnzBall.alsarc.zs"));
  });

  test("the test plateau gives every file the game needs, with room in the size table", () => {
    const result = applyBnzonPatch(parseBnzon(readFileSync(examplePath, "utf-8")), romfs);
    const paths = [...result.files.keys()].sort();
    assert.deepEqual(paths, [
      "ObjectData/Voxel/BnzTestPlateau.alsarc.zs",
      "Pack/Actor/PieceMod_BnzTestPlateau.pack.zs",
      // The places its new files need when the map is loaded again (core/patcher/resourceCapacity.ts).
      "RSDB/HeapSize.Product.200.rstbl.byml.zs",
      "StageData/RaceLevelStage.alsarc.zs",
      "System/Resource/ResourceSizeTable.Product.rsizetable.zs",
      "SystemData/PreLoadList/RaceLevelStage_1.byml.zs",
      "SystemData/PreLoadList/RaceLevelStage_2.byml.zs",
      "SystemData/PreLoadList/RaceLevelStage_3.byml.zs",
      "Voxel/Geometry/BnzTestPlateau.alsarc.zs",
    ]);
    const file = (gamePath: string): Uint8Array => {
      const stored = result.files.get(gamePath);
      assert.ok(stored !== undefined, gamePath);
      return decompressZstd(stored);
    };

    // The map holds the piece in its terrain list, in every scenario, under its own actor.
    const patched = openStageMap({ readFile: file, has: (gamePath) => result.files.has(gamePath) }, "RaceLevelStage");
    for (const scenario of patched.scenarios) {
      const list = scenario.entries.get("VoxelObjList");
      assert.ok(isBymlArray(list));
      const last = list.items.at(-1);
      assert.ok(last !== undefined);
      assert.equal(valueAt(last, "UnitConfigName"), "PieceMod_BnzTestPlateau");
      assert.deepEqual(valueAt(last, "Translate.Y"), { $f32: -115 });
    }

    // Each preload list names the actor pack and the geometry.
    for (const scenarioNumber of [1, 2, 3]) {
      const list = readByml(file(`SystemData/PreLoadList/RaceLevelStage_${scenarioNumber}.byml.zs`)).root;
      assert.ok(list !== null && isBymlArray(list));
      assert.ok(list.items.includes("Pack/Actor/PieceMod_BnzTestPlateau.pack"));
      assert.ok(list.items.includes("Voxel/Geometry/BnzTestPlateau.alsarc"));
    }

    // The actor pack holds our two members and the borrowed visibility box.
    const pack = readSarc(file("Pack/Actor/PieceMod_BnzTestPlateau.pack.zs")).files;
    assert.ok(pack.has("Actor/PieceMod_BnzTestPlateau.al__Actor__ActorParam.bgyml"));
    assert.ok(pack.has("Component/VoxelParts/PieceMod_BnzTestPlateau.al__Actor__VoxelPartsParam.bgyml"));
    assert.ok(pack.has("Component/Clipping/ForestLevelParts088.al__Actor__ClippingParam.bgyml"));

    // Every new file and every new pack member has room, and the map got at least the room it had.
    const table = readResourceSizeTable(file(RESOURCE_SIZE_TABLE_PATH));
    const gameTable = readResourceSizeTable(romfs.readFile(RESOURCE_SIZE_TABLE_PATH));
    for (const key of [
      "ObjectData/Voxel/BnzTestPlateau.alsarc",
      "Voxel/Geometry/BnzTestPlateau.alsarc",
      "Pack/Actor/PieceMod_BnzTestPlateau.pack",
      "Actor/PieceMod_BnzTestPlateau.al__Actor__ActorParam.bgyml",
      "Component/VoxelParts/PieceMod_BnzTestPlateau.al__Actor__VoxelPartsParam.bgyml",
    ]) {
      const room = roomOf(table, key);
      assert.ok(room !== undefined && room > 0, `${key} must have room`);
    }
    for (const [gamePath, stored] of result.files) {
      if (gamePath === RESOURCE_SIZE_TABLE_PATH) {
        continue;
      }
      const room = roomOf(table, gamePath.replace(/\.zs$/, ""));
      const size = decompressZstd(stored).length;
      if (room !== undefined) {
        assert.ok(room >= size, `${gamePath}: room ${room} must hold ${size} bytes`);
      }
      const gameRoom = roomOf(gameTable, gamePath.replace(/\.zs$/, ""));
      if (gameRoom !== undefined) {
        assert.ok((room ?? 0) >= gameRoom, `${gamePath}: room must not shrink`);
      }
    }
  });

  test("a piece can take the actor of a game piece that breaks, and goes into the ObjectList", () => {
    const patch = parseBnzon(
      JSON.stringify({
        format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0",
        tool: "test", name: "breaking block", author: "test", idNamespace: "test/breaking-block", map: "RaceLevelStage", scenario: 1,
        operations: [{
          operation: "addVoxelPiece", map: "RaceLevelStage", scenarios: [3], name: "BnzTestBreakingBlock",
          partsType: "MapObjDefault", position: { X: 0, Y: 0, Z: 0 }, idSeed: "block",
          objectModel: { map: "IntervalDesertMeltStage", objectId: "a85f569d-b240-40f2-b23d-c2f3ab4b15c2" },
          shapes: [{ shape: "box", minimum: { X: 1, Y: 1, Z: 1 }, maximum: { X: 9, Y: 9, Z: 9 }, material: "Rock_Type_00" }],
        }],
      }),
    );
    const result = applyBnzonPatch(patch, romfs);
    const file = (gamePath: string): Uint8Array => {
      const stored = result.files.get(gamePath);
      if (stored !== undefined) {
        return decompressZstd(stored);
      }
      return romfs.readFile(gamePath);
    };
    const patched = openStageMap({ readFile: file, has: (gamePath) => result.files.has(gamePath) || romfs.has(gamePath) }, "RaceLevelStage");
    const objects = patched.scenarios[2]?.entries.get("ObjectList");
    assert.ok(isBymlArray(objects));
    const last = objects.items.at(-1);
    assert.ok(last !== undefined);
    assert.equal(valueAt(last, "UnitConfigName"), "PieceMod_BnzTestBreakingBlock");
    assert.equal(valueAt(last, "ModelName"), "PieceMod_BnzTestBreakingBlock");
    assert.equal(valueAt(last, "ParameterClassName"), "VoxelBreakFragmentMapParts");
    assert.equal(valueAt(last, "PlacementFileName"), "RaceLevelStage");
    const pack = readSarc(file("Pack/Actor/PieceMod_BnzTestBreakingBlock.pack.zs"));
    assert.ok(pack.files.has("Component/Audio/VoxelBreakFragmentPartsRockL.al__Actor__AudioParam.bgyml"), "the model's own parts");
  });

  test("a moving piece keeps the next point of its model, with a new Id and the piece's actor", () => {
    const patch = parseBnzon(
      JSON.stringify({
        format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0",
        tool: "test", name: "rising block", author: "test", idNamespace: "test/rising-block", map: "RaceLevelStage", scenario: 1,
        operations: [{
          operation: "addVoxelPiece", map: "RaceLevelStage", scenarios: [3], name: "BnzTestRisingBlock",
          partsType: "MapObjDefault", position: { X: 0, Y: 0, Z: 0 }, idSeed: "rising",
          objectModel: { map: "IceTrialStage", objectId: "a85d53b9-a9b7-44b1-9fc2-3743c53b9b62", keepLinks: ["KeyMoveNext"] },
          shapes: [{ shape: "box", minimum: { X: 1, Y: 1, Z: 1 }, maximum: { X: 9, Y: 9, Z: 9 }, material: "Rock_Type_00" }],
          set: { "Links.KeyMoveNext.0.Translate": { X: { $f32: 0 }, Y: { $f32: 40 }, Z: { $f32: 0 } } },
        }],
      }),
    );
    const result = applyBnzonPatch(patch, romfs);
    const stored = result.files.get("StageData/RaceLevelStage.alsarc.zs");
    assert.ok(stored !== undefined);
    const patched = openStageMap({ readFile: (gamePath) => (gamePath === "StageData/RaceLevelStage.alsarc.zs" ? decompressZstd(stored) : romfs.readFile(gamePath)), has: (gamePath) => romfs.has(gamePath) }, "RaceLevelStage");
    const objects = patched.scenarios[2]?.entries.get("ObjectList");
    assert.ok(isBymlArray(objects));
    const last = objects.items.at(-1);
    assert.ok(last !== undefined);
    assert.equal(valueAt(last, "Links.KeyMoveNext.0.UnitConfigName"), "PieceMod_BnzTestRisingBlock");
    assert.notEqual(valueAt(last, "Links.KeyMoveNext.0.Id"), "919368b0-d325-41f9-8289-92b6a7ad6f1b");
    assert.throws(() => valueAt(last, "Links.SwitchStart"), /no value/, "only the kept links");
  });

  test("a model that is not made of voxels is refused", () => {
    const text = JSON.stringify({
      format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0",
      tool: "test", name: "x", author: "test", idNamespace: "test/x", map: "RaceLevelStage", scenario: 1,
      operations: [{
        operation: "addVoxelPiece", map: "RaceLevelStage", name: "BnzTestNotVoxel", partsType: "MapObjDefault",
        position: { X: 0, Y: 0, Z: 0 }, idSeed: "x",
        objectModel: { map: "RaceLevelStage", objectId: "f80add34-6e6f-41b8-86f3-74fc493447ef" },
        shapes: [{ shape: "box", minimum: { X: 1, Y: 1, Z: 1 }, maximum: { X: 2, Y: 2, Z: 2 }, material: "Rock_Type_00" }],
      }],
    });
    assert.throws(() => applyBnzonPatch(parseBnzon(text), romfs), /not made of voxels/);
  });

  test("a piece name that the game already uses is refused", () => {
    const text = readFileSync(examplePath, "utf-8").replace('"BnzTestPlateau"', '"CoreLevelParts00"');
    assert.throws(() => applyBnzonPatch(parseBnzon(text), romfs), /already exists/);
  });

  test("the test plateau example is a valid patch with a cylinder of stone", () => {
    const patch = parseBnzon(readFileSync(join(dirname(examplePath), "race-test-plateau.bnzon"), "utf-8"));
    const operation = patch.operations[0];
    assert.ok(operation !== undefined && operation.operation === "addVoxelPiece");
    assert.ok(operation.source.kind === "shapes");
    assert.equal(operation.source.shapes[0]?.material, "Rock_Type_00");
  });

  test("a piece derived from a game piece gets the rain's paint, the game piece's pack and its placement", () => {
    const placement = { X: 262.13, Y: 23.51, Z: 97.22 };
    const patch = parseBnzon(
      JSON.stringify({
        format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0",
        tool: "test", name: "derived island", author: "test", idNamespace: "test/derived-island", map: "RaceLevelStage", scenario: 1,
        operations: [{
          operation: "addVoxelPiece", map: "RaceLevelStage", scenarios: [3], name: "BnzTestIsland",
          partsType: "MapObjDefault", position: placement, idSeed: "island",
          derived: {
            piece: "RaceLevelParts04", rotation: { X: 0, Y: -83.91, Z: 0 }, cellSize: 1, scale: { X: 0.7008, Y: 0.3735, Z: 0.6952 },
            rainfalls: [{
              model: "AreaCubeCenter", center: { X: 265.7, Y: 19.31, Z: 111.56 }, rotation: { X: 0, Y: -75.57, Z: 0 }, scale: { X: 6, Y: 2, Z: 6 },
              material: "Grass_Type_00", target: "Rock_Type_00", shapeWidth: 6, shapeHeight: 2.5, interval: 2,
            }],
          },
        }],
      }),
    );
    const result = applyBnzonPatch(patch, romfs);
    const file = (gamePath: string): Uint8Array => {
      const stored = result.files.get(gamePath);
      return stored !== undefined ? decompressZstd(stored) : romfs.readFile(gamePath);
    };
    const voxelFiles = readSarc(file("ObjectData/Voxel/BnzTestIsland.alsarc.zs")).files;
    assert.deepEqual([...voxelFiles.keys()].sort(), ["Grass_Type_00.vgeob", "Rock_Type_00.vgeob"]);
    const geometry = readSarc(file("Voxel/Geometry/BnzTestIsland.alsarc.zs")).files.get("BnzTestIsland.al__gen__VoxelGeometry.bgyml");
    assert.ok(geometry !== undefined);
    assert.deepEqual(valueAt(readByml(geometry).root ?? { kind: "hash", entries: new Map() }, "CellSize"), { $f32: 1 });
    const pack = readSarc(file("Pack/Actor/PieceMod_BnzTestIsland.pack.zs")).files;
    assert.ok(pack.has("Component/Clipping/RaceLevelParts04.al__Actor__ClippingParam.bgyml"), "the game piece's own box");
    assert.ok(pack.has("Component/ModelClusterUser/RaceLevelParts04.al__Actor__ModelClusterUser.bgyml"), "its decorations");
    const patched = openStageMap({ readFile: file, has: (gamePath) => result.files.has(gamePath) || romfs.has(gamePath) }, "RaceLevelStage");
    const terrain = patched.scenarios[2]?.entries.get("VoxelObjList");
    assert.ok(isBymlArray(terrain));
    const last = terrain.items.at(-1);
    assert.ok(last !== undefined);
    assert.equal(valueAt(last, "UnitConfigName"), "PieceMod_BnzTestIsland");
    assert.deepEqual(valueAt(last, "Scale.Y"), { $f32: Math.fround(0.3735) });
    assert.deepEqual(valueAt(last, "Rotate.Y"), { $f32: Math.fround(-83.91) });
    assert.ok(result.report.some((line) => /derived from RaceLevelParts04 on cells of 1 m, 1 rain\(s\) painted \([1-9]/.test(line)), result.report.join(" | "));
  });
  test("a derived piece's materials: its rock slot made soil; a slot that is not one, refused", () => {
    const derivedPatch = (materials: unknown): string =>
      JSON.stringify({
        format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0",
        tool: "test", name: "derived materials", author: "test", idNamespace: "test/derived-materials", map: "RaceLevelStage", scenario: 1,
        operations: [{
          operation: "addVoxelPiece", map: "RaceLevelStage", scenarios: [3], name: "BnzTestPainted",
          partsType: "MapObjDefault", position: { X: 262.13, Y: 23.51, Z: 97.22 }, idSeed: "painted",
          derived: { piece: "RaceLevelParts04", rotation: { X: 0, Y: 0, Z: 0 }, scale: { X: 1, Y: 1, Z: 1 }, materials, rainfalls: [] },
        }],
      });
    const result = applyBnzonPatch(parseBnzon(derivedPatch({ Rock_Type_00: "Soil_Type_00" })), romfs);
    const stored = result.files.get("ObjectData/Voxel/BnzTestPainted.alsarc.zs");
    assert.ok(stored !== undefined);
    assert.deepEqual([...readSarc(decompressZstd(stored)).files.keys()].sort(), ["Soil_Type_00.vgeob"]);
    assert.ok(result.report.some((line) => line.includes("materials Rock_Type_00 → Soil_Type_00")), result.report.join(" | "));
    assert.throws(() => parseBnzon(derivedPatch({ Rock_Type_00: "Soil" })), /derived\.materials\.Rock_Type_00 must be a material slot/);
    assert.throws(() => parseBnzon(derivedPatch(["Soil_Type_00"])), /derived\.materials must be an object/);
  });
}
