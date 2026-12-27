/**
 * The worlds of the real game, in the order of the list of the maps: the 20 layers, then DK Island. The ground of DK
 * Island is only in the add-on content.
 */

import assert from "node:assert/strict";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { readGameMaps } from "../../core/game/gameWorlds.ts";
import { readFieldMesh } from "../../core/voxel/ground/groundMesh.ts";
import { readMaterialTable } from "../../core/voxel/ground/materialTable.ts";
import { sceneOf } from "../../core/voxel/materials/palettes.ts";
import { buildPieceMesh } from "../../editor/viewer/gameModels/pieceMesh.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { testOnAddOnContent, testOnGame } from "../support/gameFiles.ts";

testOnGame("the map list holds the 20 layers, then DK Island with its own map and scenarios", ({ romfs }) => {
  const worlds = readGameMaps(romfs).filter((map) => map.kind === "layers");
  assert.equal(worlds.length, 21);
  assert.deepEqual(worlds.slice(0, 3).map((world) => world.stage), ["GroundLevelStage", "UnderLevelStage", "LakeLevelStage"]);
  assert.equal(worlds[19]?.stage, "CityLevelStage");
  const island = worlds[20];
  assert.equal(island?.key, "DKIsland");
  assert.equal(island?.stage, "IslandLevelStage");
  // The map of the island has seven scenarios, and so has its file.
  assert.equal(island?.scenarios.length, 7);
  assert.equal(worlds.filter((world) => world.stage === "IslandLevelStage").length, 1);
});

testOnGame("the other kinds of map come from the layers' sheets, each map once, and the game has them all", ({ romfs }) => {
  const maps = readGameMaps(romfs);
  assert.equal(new Set(maps.map((map) => map.stage)).size, maps.length);
  const of = (kind: string): string[] => maps.filter((map) => map.kind === kind).map((map) => map.stage);
  assert.equal(of("layers").length, 21);
  assert.ok(of("challenges").includes("HangCeilingLiftStage") && of("challenges").includes("ShovelSnowStage"));
  assert.deepEqual(of("trials").filter((stage) => stage.endsWith("TrialStage")).length, 6);
  assert.ok(of("battles").includes("VersusGushAStage") && of("battles").every((stage) => /Versus|Rush/.test(stage)));
  assert.ok(of("bonus").length > 5 && of("bonus").every((stage) => stage.startsWith("Bonus")));
  assert.ok(of("between").includes("IntervalLakeHillStage"));
  for (const map of maps) {
    assert.ok(romfs.has(`StageData/${map.stage}.alsarc.zs`), map.stage);
    assert.ok(map.scenarios.length >= 1 && (map.kind === "layers") === (map.layers.length === 0), map.stage);
  }
  // A bonus room that several layers share.
  assert.ok((maps.find((map) => map.stage === "BonusDigAStage")?.layers.length ?? 0) > 1);
});

testOnAddOnContent("with the add-on content, DK Island's ground is read: its pieces' voxels and its precomputed field", ({ romfs }) => {
  // A piece of the ground of the island. Only the add-on content has its voxels.
  assert.ok(romfs.has("ObjectData/Voxel/IslandLevelParts02.alsarc.zs"));
  const piece = buildPieceMesh(romfs, "IslandLevelParts02", 50_000);
  assert.equal(piece.problem, null);
  assert.ok(piece.materials.some((material) => material.indices.length > 0));
  // The ground of the island that the game computed before, in scenario 1.
  const map = readByml(readSarc(romfs.readFile("StageData/IslandLevelStage.alsarc.zs")).files.get("IslandLevelStage.byml") ?? new Uint8Array()).root;
  assert.ok(map !== null);
  const field = valueAt(map, "0.VoxelField.0.Id");
  assert.equal(typeof field, "string");
  const scene = sceneOf(romfs, "IslandLevelStage", 1);
  assert.equal(scene, "IslandLevelStageScenario01");
  const materials = readMaterialTable(romfs, scene ?? "");
  const { parts } = readFieldMesh(romfs, { scene: scene ?? "", field: String(field), materials, maxSamples: 50_000 });
  assert.ok(parts.some((part) => part.indices.length > 0));
});
