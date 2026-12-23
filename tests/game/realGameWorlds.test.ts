/**
 * The worlds of the map list, read from the user's real game: the 20 layers in the game's order, then DK Island, which
 * has a sheet but is not in the layers' list; and DK Island's ground, which only the add-on content holds. Without a
 * game installation (or without add-on content, for the ground), these tests are skipped and say why.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readGameMaps, readGameWorlds } from "../../core/game/gameWorlds.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { readMaterialTable, readVoxelFieldParts } from "../../core/voxel/voxelConst.ts";
import { sceneOf } from "../../core/voxel/voxelMaterials.ts";
import { buildPieceMesh } from "../../editor/viewer/pieceMesh.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();

test("the map list holds the 20 layers, then DK Island with its own map and scenarios", (context) => {
  if ("skipReason" in configured) {
    context.skip(configured.skipReason);
    return;
  }
  const worlds = readGameWorlds(configured.romfs);
  assert.equal(worlds.length, 21);
  assert.deepEqual(worlds.slice(0, 3).map((world) => world.stage), ["GroundLevelStage", "UnderLevelStage", "LakeLevelStage"]);
  assert.equal(worlds[19]?.stage, "CityLevelStage");
  const island = worlds[20];
  assert.equal(island?.key, "DKIsland");
  assert.equal(island?.stage, "IslandLevelStage");
  // The island's map has seven scenarios, as many as its map file.
  assert.equal(island?.scenarios.length, 7);
  assert.equal(worlds.filter((world) => world.stage === "IslandLevelStage").length, 1);
});

test("the other kinds of map come from the layers' sheets, each map once, and the game has them all", (context) => {
  if ("skipReason" in configured) {
    context.skip(configured.skipReason);
    return;
  }
  const maps = readGameMaps(configured.romfs);
  assert.equal(new Set(maps.map((map) => map.stage)).size, maps.length);
  const of = (kind: string): string[] => maps.filter((map) => map.kind === kind).map((map) => map.stage);
  assert.equal(of("layers").length, 21);
  assert.ok(of("challenges").includes("HangCeilingLiftStage") && of("challenges").includes("ShovelSnowStage"));
  assert.deepEqual(of("trials").filter((stage) => stage.endsWith("TrialStage")).length, 6);
  assert.ok(of("battles").includes("VersusGushAStage") && of("battles").every((stage) => /Versus|Rush/.test(stage)));
  assert.ok(of("bonus").length > 5 && of("bonus").every((stage) => stage.startsWith("Bonus")));
  assert.ok(of("between").includes("IntervalLakeHillStage"));
  for (const map of maps) {
    assert.ok(configured.romfs.has(`StageData/${map.stage}.alsarc.zs`), map.stage);
    assert.ok(map.scenarios.length >= 1 && (map.kind === "layers") === (map.layers.length === 0), map.stage);
  }
  // A bonus room several layers share.
  assert.ok((maps.find((map) => map.stage === "BonusDigAStage")?.layers.length ?? 0) > 1);
});

test("with the add-on content, DK Island's ground is read: its pieces' voxels and its precomputed field", (context) => {
  if ("skipReason" in configured) {
    context.skip(configured.skipReason);
    return;
  }
  if (!configured.hasAddOnContent) {
    context.skip("This installation has no add-on content (no aoc-<n> folder): DK Island's ground is not in it.");
    return;
  }
  // A piece of the island's ground: its voxels are only in the add-on content.
  assert.ok(configured.romfs.has("ObjectData/Voxel/IslandLevelParts02.alsarc.zs"));
  const piece = buildPieceMesh(configured.romfs, "IslandLevelParts02", 50_000);
  assert.equal(piece.problem, null);
  assert.ok(piece.materials.some((material) => material.indices.length > 0));
  // The island's precomputed field, scenario 1.
  const map = readByml(readSarc(configured.romfs.readFile("StageData/IslandLevelStage.alsarc.zs")).files.get("IslandLevelStage.byml") ?? new Uint8Array()).root;
  assert.ok(map !== null);
  const field = valueAt(map, "0.VoxelField.0.Id");
  assert.equal(typeof field, "string");
  const scene = sceneOf(configured.romfs, "IslandLevelStage", 1);
  assert.equal(scene, "IslandLevelStageScenario01");
  const materials = readMaterialTable(configured.romfs, scene ?? "");
  const { parts } = readVoxelFieldParts(configured.romfs, scene ?? "", String(field), materials, 50_000);
  assert.ok(parts.some((part) => part.indices.length > 0));
});
